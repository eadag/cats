import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormsModule, ReactiveFormsModule, FormControl, FormGroup, Validators } from '@angular/forms';
import { ValidateFormDirective, ValidationFieldDirective } from './validate-form.directive';
import { EnglishDateInputComponent } from '../components/date-input/english-date-input.component';

@Component({ standalone: true, imports: [FormsModule, ValidationFieldDirective, ValidateFormDirective, EnglishDateInputComponent], template: `
  <form [id]="formId" appValidateForm (ngSubmit)="save()">
    <label>Name <input name="name" [(ngModel)]="name" required aria-describedby="name-help"></label>
    <span id="name-help">Enter your name.</span>
    <label>Category <select name="category" [(ngModel)]="category" required><option [ngValue]="null">Choose</option><option [ngValue]="1">Internal</option></select></label>
    <label>Date <app-english-date-input name="date" label="Start date" [(ngModel)]="date" required /></label>
    <fieldset><legend>Course satisfaction</legend><input type="radio" name="rating" [value]="1" [(ngModel)]="rating" required><input type="radio" name="rating" [value]="2" [(ngModel)]="rating" required></fieldset>
    <button type="button" (click)="receipt = true" data-validation-label="Receipt" [attr.data-required-missing]="!receipt">Choose file</button>
    <div data-required-group data-validation-label="Role"><input type="checkbox" name="role" [(ngModel)]="role"></div>
    <input name="protected" required disabled>
    <button type="reset">Reset</button>
  </form><button type="submit" [attr.form]="formId">Save</button>` })
class FormHost {
  private static sequence = 0;
  readonly formId = 'validation-test-' + ++FormHost.sequence;
  name = ''; category: number | null = null; date = ''; rating: number | null = null; receipt = false; role = false;
  save = vi.fn();
}

@Component({ standalone: true, imports: [FormsModule, ValidationFieldDirective, ValidateFormDirective], template: `
  <section appValidateForm><label>Review Comment<textarea [(ngModel)]="comment" required></textarea></label>
  <button type="button" data-validate-action (click)="review()">Approve</button><button type="button" (click)="close()">Close</button></section>` })
class ReviewHost { comment = ''; review = vi.fn(); close = vi.fn(); }

@Component({ standalone: true, imports: [ReactiveFormsModule, ValidationFieldDirective, ValidateFormDirective], template: `
  <form appValidateForm [formGroup]="form" (ngSubmit)="save()"><label>Email<input type="email" formControlName="email" required></label><button>Submit</button></form>` })
class ReactiveHost { form = new FormGroup({ email: new FormControl('', [Validators.required, Validators.email]) }); save = vi.fn(); }

// 通过真实 DOM 事件验证拦截、焦点与修正后的提交，不调用真实业务接口。
// Exercise DOM submission, focus and corrected input without calling real business endpoints.
describe('Submit-time field validation', function () {
  beforeEach(function () { HTMLElement.prototype.scrollIntoView = vi.fn(); });
  it('blocks empty submission, focuses the first field and covers dates, ratings, uploads and roles', async function () {
    const fixture = TestBed.createComponent(FormHost); fixture.changeDetectorRef.markForCheck(); fixture.detectChanges(); await fixture.whenStable(); fixture.changeDetectorRef.markForCheck(); fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    root.querySelector<HTMLButtonElement>('button[form]')!.click();
    expect(fixture.componentInstance.save).not.toHaveBeenCalled();
    expect(root.ownerDocument.activeElement).toBe(root.querySelector('input[name="name"]'));
    expect(root.querySelectorAll('.validation-message')).toHaveLength(6);
    expect(root.textContent).toContain('Receipt is required.');
    expect(root.textContent).toContain('Course satisfaction is required.');
    expect(root.querySelector('input[name="name"]')!.getAttribute('aria-describedby')).toContain('name-help');
    expect(root.querySelector('input[disabled]')!.classList.contains('validation-invalid')).toBe(false);
    fixture.destroy();
  });
  it('rejects spaces and allows corrected form values to submit without residual errors', async function () {
    const fixture = TestBed.createComponent(FormHost); fixture.changeDetectorRef.markForCheck(); fixture.detectChanges(); await fixture.whenStable(); fixture.changeDetectorRef.markForCheck(); fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement; const page = fixture.componentInstance;
    const name = root.querySelector<HTMLInputElement>('input[name="name"]')!;
    name.value = '   '; name.dispatchEvent(new Event('input', { bubbles: true }));
    const category = root.querySelector('select')!; category.value = category.options[1].value; category.dispatchEvent(new Event('change', { bubbles: true }));
    const date = root.querySelector<HTMLInputElement>('app-english-date-input input')!;
    date.value = '2030-01-02'; date.dispatchEvent(new Event('input', { bubbles: true }));
    root.querySelectorAll<HTMLInputElement>('input[type="radio"]')[1].click();
    root.querySelector<HTMLButtonElement>('[data-validation-label="Receipt"]')!.click();
    root.querySelector<HTMLInputElement>('input[type="checkbox"]')!.click();
    fixture.changeDetectorRef.markForCheck(); fixture.detectChanges(); await fixture.whenStable(); fixture.changeDetectorRef.markForCheck(); fixture.detectChanges();
    root.querySelector<HTMLButtonElement>('button[form]')!.click();
    expect(page.save).not.toHaveBeenCalled(); expect(Array.from(root.querySelectorAll('.validation-message')).map(function (item) { return item.textContent; })).toEqual(['Name is required.']);
    name.value = 'Alex'; name.dispatchEvent(new Event('input', { bubbles: true })); fixture.changeDetectorRef.markForCheck(); fixture.detectChanges(); await fixture.whenStable(); fixture.changeDetectorRef.markForCheck(); fixture.detectChanges();
    root.querySelector<HTMLButtonElement>('button[form]')!.click();
    expect(page.save).toHaveBeenCalledOnce(); expect(root.querySelector('.validation-message')).toBeNull();
    expect(root.querySelector('input[name="name"]')!.getAttribute('aria-describedby')).toBe('name-help');
    fixture.destroy();
  });
  it('focuses a custom date input and clears generated messages on reset', async function () {
    const fixture = TestBed.createComponent(FormHost); fixture.changeDetectorRef.markForCheck(); fixture.detectChanges(); await fixture.whenStable(); fixture.changeDetectorRef.markForCheck(); fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    const name = root.querySelector<HTMLInputElement>('input[name="name"]')!;
    name.value = 'Alex'; name.dispatchEvent(new Event('input', { bubbles: true }));
    const category = root.querySelector('select')!; category.value = category.options[1].value; category.dispatchEvent(new Event('change', { bubbles: true }));
    fixture.changeDetectorRef.markForCheck(); fixture.detectChanges(); await fixture.whenStable(); fixture.changeDetectorRef.markForCheck(); fixture.detectChanges();
    root.querySelector<HTMLButtonElement>('button[form]')!.click();
    expect(root.ownerDocument.activeElement).toBe(root.querySelector('app-english-date-input input'));
    root.querySelector<HTMLButtonElement>('button[type="reset"]')!.click();
    expect(root.querySelector('.validation-message')).toBeNull(); fixture.destroy();
  });
  it('clears a corrected field without moving focus while typing', async function () {
    const fixture = TestBed.createComponent(ReactiveHost); fixture.changeDetectorRef.markForCheck(); fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement; root.querySelector('button')!.click();
    const input = root.querySelector('input')!;
    input.value = 'alex@example.com'; input.dispatchEvent(new Event('input', { bubbles: true }));
    await new Promise(function (resolve) { setTimeout(resolve, 10); });
    expect(root.querySelector('.validation-message')).toBeNull();
    expect(root.ownerDocument.activeElement).toBe(input);
    expect(fixture.componentInstance.save).not.toHaveBeenCalled(); fixture.destroy();
  });
  it('validates reactive email constraints before invoking submit', function () {
    const fixture = TestBed.createComponent(ReactiveHost); fixture.changeDetectorRef.markForCheck(); fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    fixture.componentInstance.form.controls.email.setValue('invalid'); root.querySelector('button')!.click();
    expect(root.textContent).toContain('Enter a valid email.'); expect(fixture.componentInstance.save).not.toHaveBeenCalled();
    fixture.componentInstance.form.controls.email.setValue('alex@example.com'); root.querySelector('button')!.click();
    expect(fixture.componentInstance.save).toHaveBeenCalledOnce(); fixture.destroy();
  });
  it('blocks empty review actions but leaves Close available', async function () {
    const fixture = TestBed.createComponent(ReviewHost); fixture.changeDetectorRef.markForCheck(); fixture.detectChanges(); await fixture.whenStable(); fixture.changeDetectorRef.markForCheck(); fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    root.querySelector<HTMLButtonElement>('[data-validate-action]')!.click();
    expect(fixture.componentInstance.review).not.toHaveBeenCalled();
    expect(root.ownerDocument.activeElement).toBe(root.querySelector('textarea'));
    root.querySelectorAll<HTMLButtonElement>('button')[1].click(); expect(fixture.componentInstance.close).toHaveBeenCalledOnce();
    fixture.componentInstance.comment = 'Approved for professional development.'; fixture.changeDetectorRef.markForCheck(); fixture.detectChanges(); await fixture.whenStable(); fixture.changeDetectorRef.markForCheck(); fixture.detectChanges();
    root.querySelector<HTMLButtonElement>('[data-validate-action]')!.click(); expect(fixture.componentInstance.review).toHaveBeenCalledOnce(); fixture.destroy();
  });
});
