import { TestBed } from '@angular/core/testing';
import { ActivatedRoute } from '@angular/router';
import { of, throwError } from 'rxjs';
import { HttpErrorResponse } from '@angular/common/http';
import { ReferenceDataComponent } from './reference-data.component';
import { AdminManagementService } from '../../../services/admin-management.service';
describe('Admin reference forms', function () {
  it('sends only designation fields and does not initialize balances', async function () {
    const api = {
      records: vi.fn(function () {
        return of([]);
      }),
      save: vi.fn(function () {
        return of({});
      }),
      action: vi.fn(),
    };
    TestBed.configureTestingModule({
      imports: [ReferenceDataComponent],
      providers: [
        { provide: AdminManagementService, useValue: api },
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { data: { referenceKind: 'designations' } } },
        },
      ],
    });
    const fixture = TestBed.createComponent(ReferenceDataComponent);
    const page = fixture.componentInstance;
    await page.load();
    page.edit({
      designationId: 7,
      designationName: 'Professional',
      annualEntitledDays: 10,
      annualEntitledBudget: 2000,
      createdAt: 'not editable',
    });
    expect(api.save).not.toHaveBeenCalled();
    page.form['annualEntitledDays'] = 12;
    await page.save();
    expect(api.save).toHaveBeenCalledWith('/designations', 7, {
      designationName: 'Professional',
      annualEntitledDays: 12,
      annualEntitledBudget: 2000,
    });
    expect(api.action).not.toHaveBeenCalled();
  });
  it('shows only Course Domains with fixed choices and never loads or initializes categories', async function () {
    const api = {
      records: vi.fn(function () {
        return of([]);
      }),
      action: vi.fn(function () {
        return of([]);
      }),
    };
    TestBed.configureTestingModule({
      imports: [ReferenceDataComponent],
      providers: [
        { provide: AdminManagementService, useValue: api },
        { provide: ActivatedRoute, useValue: { snapshot: { data: { referenceKind: 'domains' } } } },
      ],
    });
    const fixture = TestBed.createComponent(ReferenceDataComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const page = fixture.componentInstance;
    expect(fixture.nativeElement.querySelector('h1').textContent.trim()).toBe('Course Domains');
    expect(fixture.nativeElement.querySelectorAll('table').length).toBe(1);
    expect(fixture.nativeElement.querySelector('table').getAttribute('aria-label')).toBe('Course Domains');
    expect(fixture.nativeElement.textContent).not.toContain('Course Categories');
    expect(fixture.nativeElement.textContent).not.toContain('Initialise missing categories');
    expect(api.records).not.toHaveBeenCalledWith('/course-categories');
    expect(api.records).toHaveBeenCalledWith('/course-domains?includeInactive=true');
    page.edit();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelectorAll('form select option').length).toBe(6);
    expect(api.action).not.toHaveBeenCalled();

  });
});

// 测试环境不实现原生 dialog；仅模拟打开状态，真实焦点隔离另外在浏览器验证。
// The test DOM lacks native dialog methods; simulate open state and verify real focus isolation in the browser.
beforeAll(function () {
  HTMLDialogElement.prototype.showModal = function () { this.setAttribute('open', ''); };
  HTMLDialogElement.prototype.close = function () { this.removeAttribute('open'); };
});

describe('Admin modal saving', function () {
  it('preserves failed input in the dialog and closes only after confirmed success', async function () {
    const api = {
      records: vi.fn(function () { return of([]); }),
      save: vi.fn(function () { return throwError(function () { return new HttpErrorResponse({ status: 409, error: { message: 'Designation already exists.' } }); }); })
    };
    TestBed.configureTestingModule({ imports: [ReferenceDataComponent], providers: [
      { provide: AdminManagementService, useValue: api },
      { provide: ActivatedRoute, useValue: { snapshot: { data: { referenceKind: 'designations' } } } }
    ] });
    const fixture = TestBed.createComponent(ReferenceDataComponent);
    fixture.detectChanges(); await fixture.whenStable();
    const page = fixture.componentInstance;
    page.edit(); page.form = { designationName: 'Professional', annualEntitledDays: 10, annualEntitledBudget: 2000 };
    fixture.detectChanges(); await fixture.whenStable();
    await page.save(); fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('dialog[open]')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('dialog [role="alert"]').textContent).toContain('already exists');
    expect(page.form['designationName']).toBe('Professional');
    api.save.mockImplementation(function () { return of({}) as never; });
    await page.save(); fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('dialog')).toBeNull();
    expect(page.notice()).toContain('saved');
  });
});
