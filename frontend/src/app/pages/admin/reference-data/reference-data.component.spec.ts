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
        return of([{ domainId: 1, domainCode: 'TECH', domainName: 'TECHNOLOGY', active: true }]);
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
    // 编号保持全大写，领域名称仍按可读名称显示。
    // Keep the code uppercase while retaining readable formatting for the domain name.
    const cells = Array.from(fixture.nativeElement.querySelectorAll('tbody td')) as HTMLElement[];
    expect(cells.some(function (cell) { return cell.textContent?.trim() === 'TECH'; })).toBe(true);
    expect(cells.some(function (cell) { return cell.textContent?.trim() === 'Technology'; })).toBe(true);
    expect(cells.some(function (cell) { return cell.textContent?.trim() === 'Tech'; })).toBe(false);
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

// 删除测试使用模拟接口，确认前与取消后都不删除真实数据。
// Mock deletion so opening and cancelling never delete real data.
describe('Public holiday deletion dialog', function () {
  it('opens a modal, cancels safely and retains a server rejection inside the dialog', async function () {
    const holiday = { holidayId: 7, holidayName: 'Test Holiday', holidayStartDate: '2030-01-01', holidayDuration: 1 };
    const api = {
      records: vi.fn(function () { return of([holiday]); }),
      deleteHoliday: vi.fn(function () { return throwError(function () { return new HttpErrorResponse({ status: 409, error: { message: 'Protected training records exist.' } }); }); })
    };
    TestBed.configureTestingModule({ imports: [ReferenceDataComponent], providers: [
      { provide: AdminManagementService, useValue: api },
      { provide: ActivatedRoute, useValue: { snapshot: { data: { referenceKind: 'holidays' } } } }
    ] });
    const fixture = TestBed.createComponent(ReferenceDataComponent);
    fixture.detectChanges(); await fixture.whenStable(); fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    const button = root.querySelector<HTMLButtonElement>('tbody .danger')!;
    button.click(); fixture.detectChanges();
    let dialog = root.querySelector<HTMLDialogElement>('dialog[open]')!;
    expect(dialog.getAttribute('aria-label')).toBe('Delete Public Holiday');
    expect(dialog.textContent).toContain('Test Holiday');
    expect(api.deleteHoliday).not.toHaveBeenCalled();
    dialog.dispatchEvent(new Event('cancel', { cancelable: true })); fixture.detectChanges();
    expect(root.querySelector('dialog')).toBeNull(); expect(api.deleteHoliday).not.toHaveBeenCalled();
    button.click(); fixture.detectChanges();
    dialog = root.querySelector<HTMLDialogElement>('dialog[open]')!;
    dialog.querySelector<HTMLButtonElement>('.primary')!.click();
    await fixture.whenStable(); fixture.detectChanges();
    expect(api.deleteHoliday).toHaveBeenCalledExactlyOnceWith(7);
    expect(dialog.querySelector('[role="alert"]')!.textContent).toContain('Protected training records');
    api.deleteHoliday.mockImplementation(function () { return of({}) as never; });
    dialog.querySelector<HTMLButtonElement>('.primary')!.click();
    await fixture.whenStable(); fixture.detectChanges();
    expect(root.querySelector('dialog')).toBeNull();
  });
});

// 日历不显示重复切换或表格筛选，且隐藏的搜索条件不会遗漏假期。
// The calendar omits duplicate controls and hidden table filters cannot hide holidays.
it('keeps the holiday calendar free of Month/List, search and year controls', async function () {
  const api = { records: vi.fn(function () { return of([{ holidayId: 1, holidayName: 'Test Holiday', holidayStartDate: '2030-01-01', holidayDuration: 1 }]); }) };
  TestBed.configureTestingModule({ imports: [ReferenceDataComponent], providers: [
    { provide: AdminManagementService, useValue: api },
    { provide: ActivatedRoute, useValue: { snapshot: { data: { referenceKind: 'holidays' } } } }
  ] });
  const fixture = TestBed.createComponent(ReferenceDataComponent);
  fixture.detectChanges(); await fixture.whenStable(); fixture.detectChanges();
  const page = fixture.componentInstance; const root: HTMLElement = fixture.nativeElement;
  page.search = 'unmatched'; page.yearFilter = '2040';
  Array.from(root.querySelectorAll('button')).find(function (button) { return button.textContent?.trim() === 'Calendar'; })!.click(); fixture.detectChanges();
  expect(root.querySelector('.filters')).toBeNull();
  expect(root.querySelector('input[type="search"]')).toBeNull();
  expect(root.querySelector('.month-grid')).not.toBeNull();
  const buttons = Array.from(root.querySelectorAll('app-admin-month button')).map(function (button) { return button.textContent?.trim(); });
  expect(buttons).not.toContain('Month'); expect(buttons).not.toContain('List'); expect(buttons).toContain('Today');
  expect(page.holidayEvents.length).toBe(1);
  Array.from(root.querySelectorAll('button')).find(function (button) { return button.textContent?.trim() === 'Table'; })!.click(); fixture.detectChanges();
  expect(root.querySelector('.filters')).not.toBeNull();
  expect(page.search).toBe('unmatched'); expect(page.yearFilter).toBe('2040');
});

// 启用及停用确认仅使用模拟接口，取消不写入，失败时保留弹窗供用户查看原因。
// Mock activation and deactivation: cancelling performs no write and failures retain the dialog with the reason.
it.each([['activate', 'Activate', false], ['deactivate', 'Deactivate', true]] as const)('confirms provider %s in a modal and keeps failures visible', async function (action, label, active) {
  const provider = { providerId: 3, providerName: 'Test Training Provider', active: active };
  const api = {
    records: vi.fn(function () { return of([provider]); }),
    action: vi.fn(function () { return throwError(function () { return new HttpErrorResponse({ status: 409, error: { message: 'Unable to ' + action + ' provider.' } }); }); })
  };
  TestBed.configureTestingModule({ imports: [ReferenceDataComponent], providers: [
    { provide: AdminManagementService, useValue: api },
    { provide: ActivatedRoute, useValue: { snapshot: { data: { referenceKind: 'providers' } } } }
  ] });
  const fixture = TestBed.createComponent(ReferenceDataComponent);
  fixture.detectChanges(); await fixture.whenStable(); fixture.detectChanges();
  const root: HTMLElement = fixture.nativeElement;
  const button = Array.from(root.querySelectorAll<HTMLButtonElement>('tbody button')).find(function (item) { return item.textContent?.trim() === label; })!;
  button.click(); fixture.detectChanges();
  let dialog = root.querySelector<HTMLDialogElement>('dialog[open]')!;
  expect(dialog.getAttribute('aria-label')).toBe(label + ' Training Provider');
  expect(dialog.textContent).toContain('Test Training Provider');
  expect(api.action).not.toHaveBeenCalled();
  dialog.dispatchEvent(new Event('cancel', { cancelable: true })); fixture.detectChanges();
  expect(root.querySelector('dialog')).toBeNull(); expect(api.action).not.toHaveBeenCalled();
  button.click(); fixture.detectChanges(); dialog = root.querySelector<HTMLDialogElement>('dialog[open]')!;
  dialog.querySelector<HTMLButtonElement>('.primary')!.click(); await fixture.whenStable(); fixture.detectChanges();
  expect(api.action).toHaveBeenCalledExactlyOnceWith('/training-providers/3/' + action);
  expect(dialog.querySelector('[role="alert"]')!.textContent).toContain('Unable to ' + action + ' provider.');
  api.action.mockImplementation(function () { return of({}) as never; });
  dialog.querySelector<HTMLButtonElement>('.primary')!.click(); await fixture.whenStable(); fixture.detectChanges();
  expect(root.querySelector('dialog')).toBeNull();
});
