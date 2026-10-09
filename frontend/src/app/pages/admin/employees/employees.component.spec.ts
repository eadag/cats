import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { HttpErrorResponse } from '@angular/common/http';
import { EmployeesComponent } from './employees.component';
import { AdminEmployeeService } from '../../../services/admin-employee.service';
import type { EmployeeDirectory, EmployeeRow } from '../../../models/admin-employee.model';

// 测试数据仅用于验证筛选、分页和写入边界，不发送到真实数据库。
// Fixtures verify filtering, pagination and write boundaries without reaching the live database.
function row(id: number, active = true): EmployeeRow {
  return { employee: { employeeNumber: 'EMP-' + String(id).padStart(6, '0'), employeeId: id, username: 'user' + id, fullName: 'Employee ' + id, email: 'u' + id + '@example.com', jobTitle: 'Engineer', isActive: active,
    reportingManagerId: null, designationId: 1, roles: [{ roleId: 's', roleName: 'STAFF' }], createdAt: '', updatedAt: '' }, balance: null, balanceFailed: false };
}
function directory(): EmployeeDirectory {
  return { rows: [row(1), row(2, false), row(3)], designations: [{ designationId: 1, designationName: 'Professional', annualEntitledBudget: 2000, annualEntitledDays: 10 },
    { designationId: 2, designationName: 'Administrative', annualEntitledBudget: 1000, annualEntitledDays: 5 }], roles: [{ roleId: 's', roleName: 'STAFF' }], currentId: 1 };
}
describe('Employees & Entitlement', function () {
  let data: EmployeeDirectory;
  let calls: number[];
  let service: { load: ReturnType<typeof vi.fn>; initialize: ReturnType<typeof vi.fn>; update: ReturnType<typeof vi.fn>; deactivate: ReturnType<typeof vi.fn> };
  beforeEach(function () {
    data = directory(); calls = [];
    service = { load: vi.fn(function () { return of(data); }), initialize: vi.fn(function (id: number) { calls.push(id); return of({}); }), update: vi.fn(function () { return of({}); }), deactivate: vi.fn(function () { return of({}); }) };
    TestBed.configureTestingModule({ imports: [EmployeesComponent], providers: [{ provide: AdminEmployeeService, useValue: service }] });
  });
  it('shows only search, role, designation and status filters and filters inactive employees', async function () {
    const fixture = TestBed.createComponent(EmployeesComponent); fixture.detectChanges(); await fixture.whenStable(); fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    expect(root.querySelectorAll('.filters select').length).toBe(3);
    expect(root.querySelector('.filters')!.textContent).not.toContain('Allowance');
    const component = fixture.componentInstance;
    const status = root.querySelectorAll<HTMLSelectElement>('.filters select')[2]; status.value = 'inactive'; status.dispatchEvent(new Event('change'));
    await fixture.whenStable(); fixture.detectChanges();
    expect(root.querySelectorAll('tbody tr').length).toBe(1); expect(root.querySelector('tbody')!.textContent).toContain('Employee 2');
    component.statusFilter = ''; component.search = 'U3@EXAMPLE.COM'; component.filterChanged();
    expect(component.filtered[0].employee.employeeId).toBe(3);
  });
  it('uses numbered pages and resets pagination after filtering', async function () {
    data.rows = []; for (let i = 1; i <= 11; i++) data.rows.push(row(i));
    const fixture = TestBed.createComponent(EmployeesComponent); fixture.detectChanges(); await fixture.whenStable(); fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    expect(root.querySelectorAll('tbody tr').length).toBe(10);
    expect(root.textContent).not.toContain('Rows per page');
    root.querySelector<HTMLButtonElement>('button[aria-label="Page 2"]')!.click(); fixture.detectChanges();
    expect(root.querySelectorAll('tbody tr').length).toBe(1); expect(root.querySelector('tbody')!.textContent).toContain('Employee 11');
    fixture.componentInstance.search = 'Employee 2'; fixture.componentInstance.filterChanged(); expect(fixture.componentInstance.page).toBe(1);
  });
  it('initialises only active training accounts with known missing balances and reports partial failure', async function () {
    data.rows[2].balanceFailed = true;
    data.rows.push(row(4)); data.rows.push(row(5));
    data.rows[4].balance = { employeeNumber: 'EMP-' + String(5).padStart(6, '0'), employeeId: 5, budgetDesignationId: 2, remainingBalance: 700, remainingDays: 3, createdAt: '', updatedAt: '' };
    service.initialize.mockImplementation(function (id: number) { calls.push(id); return id === 4 ? throwError(function () { return new HttpErrorResponse({ status: 409, error: { message: 'Already exists' } }); }) : of({}); });
    const fixture = TestBed.createComponent(EmployeesComponent); await fixture.componentInstance.load();
    await fixture.componentInstance.initializeMissing();
    expect(calls).toEqual([1, 4]); expect(fixture.componentInstance.notice()).toContain('1 of 2'); expect(fixture.componentInstance.error()).toContain('Employee 4: Already exists');
  });
  it('uses allocation designation for meters and never writes on opening View or Edit', async function () {
    const item = data.rows[0]; item.balance = { employeeNumber: 'EMP-' + String(1).padStart(6, '0'), employeeId: 1, budgetDesignationId: 2, remainingBalance: 700, remainingDays: 3, createdAt: '', updatedAt: '' };
    const fixture = TestBed.createComponent(EmployeesComponent); const component = fixture.componentInstance; await component.load();
    expect(component.percent(item, true)).toBe(60); expect(component.percent(item, false)).toBe(70);
    component.open(item, false); component.open(item, true);
    expect(service.update).not.toHaveBeenCalled(); expect(service.initialize).not.toHaveBeenCalled();
    component.saveProfile(); await fixture.whenStable();
    expect(service.update).toHaveBeenCalledWith(1, { fullName: 'Employee 1', email: 'u1@example.com', jobTitle: 'Engineer', designationId: 1 });
  });
  it('keeps failed reads distinct from missing balances and shows a disabled read-only form', async function () {
    data.rows[0].balanceFailed = true;
    const fixture = TestBed.createComponent(EmployeesComponent); fixture.detectChanges(); await fixture.whenStable(); fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Balance unavailable');
    expect(fixture.componentInstance.missing.length).toBe(1);
    fixture.componentInstance.open(data.rows[0], false); fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('fieldset').disabled).toBe(true);
    expect(fixture.nativeElement.textContent).not.toContain('Save profile');
  });
  // View 隐藏停用操作；切换 Edit 后必须确认，仍禁止停用自己和已停用账号。
  // Hide deactivation in View; require confirmation in Edit and retain self/inactive-account protections.
  it('allows deactivation only from confirmed Edit mode', async function () {
    const fixture = TestBed.createComponent(EmployeesComponent); fixture.detectChanges(); await fixture.whenStable();
    const page = fixture.componentInstance; page.open(data.rows[2], false); fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.modal-actions .danger')).toBeNull();
    page.confirmation.set('deactivate'); page.deactivate(); expect(service.deactivate).not.toHaveBeenCalled();
    page.confirmation.set(null);
    fixture.nativeElement.querySelector('.modal-actions .primary').click(); fixture.detectChanges();
    expect(page.mode()).toBe('edit');
    const button: HTMLButtonElement = fixture.nativeElement.querySelector('.modal-actions .danger');
    expect(button.disabled).toBe(false);
    page.deactivate(); expect(service.deactivate).not.toHaveBeenCalled();
    button.click(); expect(page.confirmation()).toBe('deactivate');
    page.deactivate(); await fixture.whenStable(); expect(service.deactivate).toHaveBeenCalledWith(3);
    expect(service.deactivate).toHaveBeenCalledTimes(1);
    page.open(data.rows[0], true); fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.modal-actions .danger').disabled).toBe(true);
    page.confirmation.set('deactivate'); page.deactivate(); expect(service.deactivate).toHaveBeenCalledTimes(1);
    page.open(data.rows[1], true); fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.modal-actions .danger')).toBeNull();
  });

  // 管理列表按真实余额跨页排序，未分配余额始终置后。
  // Sort the full employee list by actual balance, always placing unallocated balances last.
  it('sorts employee balances numerically across pages and resets only its page', async function () {
    data.rows = [];
    for (let id = 1; id <= 12; id++) {
      const item = row(id);
      if (id !== 12) item.balance = { employeeNumber: 'EMP-' + String(id).padStart(6, '0'), employeeId: id, budgetDesignationId: 1, remainingBalance: [0, 200, 10, 1000, 2, 50, 0, 30, 40, 60, 70, 80][id], remainingDays: 5, createdAt: '', updatedAt: '' };
      data.rows.push(item);
    }
    const fixture = TestBed.createComponent(EmployeesComponent); fixture.detectChanges(); await fixture.whenStable(); fixture.detectChanges();
    const page = fixture.componentInstance; page.page = 2;
    const button = fixture.nativeElement.querySelector('th[sortKey="balance.remainingBalance"] button');
    button.click(); fixture.detectChanges();
    expect(page.page).toBe(1);
    expect(page.visibleRows.map(function (r) { return r.balance?.remainingBalance; })).toEqual([0, 2, 10, 30, 40, 50, 60, 70, 80, 200]);
    button.click(); fixture.detectChanges(); page.page = 2;
    expect(page.visibleRows.map(function (r) { return r.balance?.remainingBalance ?? null; })).toEqual([0, null]);
    expect(service.update).not.toHaveBeenCalled();
  });

});

// 测试环境不实现原生 dialog；仅模拟打开状态，真实焦点隔离另外在浏览器验证。
// The test DOM lacks native dialog methods; simulate open state and verify real focus isolation in the browser.
beforeAll(function () {
  HTMLDialogElement.prototype.showModal = function () { this.setAttribute('open', ''); };
  HTMLDialogElement.prototype.close = function () { this.removeAttribute('open'); };
});
