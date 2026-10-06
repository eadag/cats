import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormsModule } from '@angular/forms';
import { EnglishDateInputComponent } from './english-date-input.component';
@Component({
  standalone: true,
  imports: [FormsModule, EnglishDateInputComponent],
  template: `<form #form="ngForm">
    <app-english-date-input name="date" label="Start date" [(ngModel)]="date" required /><button
      [disabled]="form.invalid"
    >
      Save
    </button>
  </form>`,
})
class Host {
  date = '';
}
describe('English date input', function () {
  it('keeps English labels and writes ISO dates through Angular forms', async function () {
    TestBed.configureTestingModule({ imports: [Host] });
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    await fixture.whenStable();
    const root: HTMLElement = fixture.nativeElement;
    root.querySelector<HTMLButtonElement>('.calendar-button')!.click();
    fixture.detectChanges();
    expect(root.textContent).toContain('January');
    const displayedMonth = Number(root.querySelector<HTMLSelectElement>('select')!.value) + 1;
    expect(root.querySelector('.grid button')!.getAttribute('aria-label')!.slice(5, 7)).toBe(String(displayedMonth).padStart(2, '0')); 
    expect(root.textContent).not.toMatch(/[\u3400-\u9fff]/);
    expect(root.querySelector('input[type="date"]')).toBeNull();
    const day = root.querySelector<HTMLButtonElement>('.grid button:not(:disabled)')!;
    const selected = day.getAttribute('aria-label');
    day.click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(fixture.componentInstance.date).toBe(selected);
    expect(root.querySelector<HTMLButtonElement>('form > button')!.disabled).toBe(false);
  });
  it('rejects impossible dates and out-of-range times without changing API formats', function () {
    TestBed.configureTestingModule({ imports: [EnglishDateInputComponent] });
    const page = TestBed.createComponent(EnglishDateInputComponent).componentInstance;
    page.writeValue('2026-02-30');
    expect(page.validate()).not.toBeNull();
    page.writeValue('2028-02-29');
    expect(page.validate()).toBeNull();
    page.mode = 'datetime-local';
    page.writeValue('2026-10-06T24:01');
    expect(page.validate()).not.toBeNull();
    page.writeValue('2026-10-06T09:30');
    expect(page.validate()).toBeNull();
    expect(page.display).toBe('2026-10-06 09:30');
    page.min = '2026-10-06T10:00';
    expect(page.validate()).toEqual({ dateRange: true });
  });
  it('invalid manual entry disables saving and empty values remain required', async function () {
    TestBed.configureTestingModule({ imports: [Host] });
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    await fixture.whenStable();
    const root: HTMLElement = fixture.nativeElement;
    const input = root.querySelector<HTMLInputElement>('input')!;
    for (const value of ['2026-02-30', '']) {
      input.value = value;
      input.dispatchEvent(new Event('input'));
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();
      expect(root.querySelector<HTMLButtonElement>('form > button')!.disabled).toBe(true);
    }
  });
  it('does not submit values from a disabled picker and preserves existing times', function () {
    TestBed.configureTestingModule({ imports: [EnglishDateInputComponent] });
    const page = TestBed.createComponent(EnglishDateInputComponent).componentInstance;
    const changed = vi.fn();
    page.registerOnChange(changed);
    page.mode = 'datetime-local';
    page.writeValue('2026-10-06T15:45');
    page.viewYear = 2026;
    page.viewMonth = 9;
    page.choose(7);
    expect(changed).toHaveBeenCalledWith('2026-10-07T15:45');
    changed.mockClear();
    page.setDisabledState(true);
    page.clear();
    expect(changed).not.toHaveBeenCalled();
  });
});
