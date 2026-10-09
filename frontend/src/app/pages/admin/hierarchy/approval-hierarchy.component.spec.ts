import { TestBed } from '@angular/core/testing';
import { HttpErrorResponse } from '@angular/common/http';
import { of, throwError } from 'rxjs';
import { ApprovalHierarchyComponent } from './approval-hierarchy.component';
import { AdminEmployeeService } from '../../../services/admin-employee.service';
import type { AdminEmployee } from '../../../models/admin-employee.model';

// 构造仅用于测试的多层组织，不插入真实数据库。
// Build a multi-level test organisation without inserting records into the real database.
function employee(id: number, name: string, managerId: number | null, manager = false, active = true): AdminEmployee {
  return { employeeNumber: 'EMP-' + String(id).padStart(6, '0'), employeeId: id, fullName: name, username: 'user' + id, email: 'u' + id + '@example.com', jobTitle: manager ? 'Team Lead' : 'Engineer',
    reportingManagerId: managerId, isActive: active, designationId: 1, createdAt: '', updatedAt: '', roles: [{ roleId: 's', roleName: 'STAFF' }, ...(manager ? [{ roleId: 'm', roleName: 'MANAGER' }] : [])] };
}
// 多个根节点、停用员工和超过一页的团队用于验证边界。
// Multiple roots, inactive accounts and a large team exercise boundary cases.
function organisation(): AdminEmployee[] {
  return [employee(1, 'A Director', null, true), employee(2, 'B Manager', 1, true), employee(3, 'C Manager', 1, true),
    employee(4, 'D Employee', 2), employee(5, 'E Employee', 2), employee(6, 'F Submanager', 2, true), employee(7, 'G Inactive', 2, false, false),
    employee(8, 'H Employee', 2), employee(9, 'I Employee', 6), employee(10, 'J Independent', null), employee(11, 'K Manager', 1, true)];
}
describe('Approval hierarchy', function () {
  let data: AdminEmployee[];
  let service: { employees: ReturnType<typeof vi.fn>; manager: ReturnType<typeof vi.fn> };
  beforeEach(function () {
    data = organisation();
    service = { employees: vi.fn(function () { return of(data); }), manager: vi.fn(function () { return of(undefined); }) };
    TestBed.configureTestingModule({ imports: [ApprovalHierarchyComponent], providers: [{ provide: AdminEmployeeService, useValue: service }] });
  });
  it('defaults to the complete company and keeps focused team navigation available', async function () {
    const fixture = TestBed.createComponent(ApprovalHierarchyComponent); fixture.detectChanges(); await fixture.whenStable(); fixture.detectChanges();
    const component = fixture.componentInstance; const root: HTMLElement = fixture.nativeElement;
    expect(component.focusId()).toBeNull(); expect(component.roots.length).toBe(2);
    expect(root.querySelectorAll('.company-forest .person').length).toBe(data.length);
    expect(root.querySelector('.company-forest')!.textContent).toContain('I Employee');
    expect(root.querySelector('.independent-employees')!.textContent).toContain('J Independent');
    expect(root.querySelector('.independent-employees')!.textContent).not.toContain('A Director');
    expect(root.querySelector('.company-root .root-node')!.textContent).toContain('A Director');
    expect(root.querySelector('.company-forest')!.lastElementChild!.classList.contains('independent-employees')).toBe(true);
    expect(root.querySelector('.company-forest app-pagination')).toBeNull();
    await component.load(); fixture.detectChanges();
    expect(component.focusId()).toBeNull();
    component.focus(1); fixture.detectChanges();
    expect(root.querySelectorAll('.branch').length).toBe(2);
    expect(root.querySelectorAll('.branch')[0].querySelectorAll('.leaf').length).toBe(4);
    const branchPages = root.querySelector<HTMLElement>('nav[aria-label="Direct branches pagination"]')!;
    branchPages.querySelector<HTMLButtonElement>('button[aria-label="Page 2"]')!.click(); fixture.detectChanges();
    expect(root.querySelectorAll('.branch').length).toBe(1); expect(root.querySelector('.branch')!.textContent).toContain('K Manager');
    component.focus(2); fixture.detectChanges(); expect(component.focusId()).toBe(2); expect(component.branchPage).toBe(1);
    component.up(); expect(component.focusId()).toBe(1);
    component.focus(null); fixture.detectChanges();
    expect(root.querySelectorAll('.company-forest .person').length).toBe(data.length);
    expect(service.manager).not.toHaveBeenCalled();
  });
  it('excludes self, descendants, inactive managers and non-manager accounts from manager choices', async function () {
    data.push(employee(12, 'L Inactive manager', null, true, false));
    const fixture = TestBed.createComponent(ApprovalHierarchyComponent); const component = fixture.componentInstance; await component.load(); component.select(data[1]);
    const ids = component.managerOptions.map(function (item) { return item.employeeId; });
    expect(ids).toEqual([1, 3, 11]); expect(component.canAssign(2, data[5])).toBe(false);
    component.managerId = 6; await component.saveManager(); expect(service.manager).not.toHaveBeenCalled(); expect(component.error()).toContain('active manager');
  });
  it('selecting a card does not mutate data; explicit save uses only the reporting-manager endpoint', async function () {
    const fixture = TestBed.createComponent(ApprovalHierarchyComponent); const component = fixture.componentInstance; await component.load(); component.select(data[3]);
    expect(service.manager).not.toHaveBeenCalled(); component.managerId = 3;
    service.manager.mockImplementation(function (id: number, managerId: number | null) { for (const item of data) if (item.employeeId === id) item.reportingManagerId = managerId; return of(undefined); });
    await component.saveManager(); expect(service.manager).toHaveBeenCalledWith(4, 3); expect(component.selected?.reportingManagerId).toBe(3);
    component.managerId = null; await component.saveManager(); expect(component.selected?.reportingManagerId).toBeNull();
  });
  // 完整组织图默认包含独立根节点和停用员工，也允许单独查看。
  // Include independent roots and inactive employees by default and allow focused viewing.
  it('shows only the org chart and still allows viewing independent and inactive employees', async function () {
    const fixture = TestBed.createComponent(ApprovalHierarchyComponent); fixture.detectChanges(); await fixture.whenStable(); fixture.detectChanges();
    const component = fixture.componentInstance; const root: HTMLElement = fixture.nativeElement;
    expect(root.querySelector('table')).toBeNull(); expect(root.querySelector('.view-switch')).toBeNull();
    expect(root.querySelector('.org-chart')).not.toBeNull();
    expect(root.querySelector('.panel-heading h2')!.textContent).toBe('Organisation chart');
    expect(root.querySelector('.chart-tools select')!.textContent).toContain('G Inactive (Inactive)');
    expect(component.missingManagers).toBe(2);
    component.focus(10); fixture.detectChanges();
    expect(root.querySelector('.root-node')!.textContent).toContain('J Independent');
    expect(root.querySelector('.chart-context')!.textContent).toContain('independent root');
    component.focus(7); fixture.detectChanges();
    expect(root.querySelector('.root-node .offline')!.textContent).toContain('G Inactive');
    expect(service.manager).not.toHaveBeenCalled();
  });
  it('exposes broken and circular chains without infinite loops or losing every root', async function () {
    data = [employee(1, 'A', 2, true), employee(2, 'B', 1, true), employee(3, 'C', 99), employee(4, 'D', null, true)];
    const fixture = TestBed.createComponent(ApprovalHierarchyComponent); const component = fixture.componentInstance; await component.load();
    expect(component.invalidLines).toBe(3); expect(component.roots.length).toBe(4);
    fixture.detectChanges(); await fixture.whenStable(); fixture.detectChanges();
    expect(fixture.nativeElement.querySelectorAll('.company-forest .person').length).toBe(4);
    component.select(data[0]); expect(component.unavailableManager).toBe(true); expect(component.managerOptions.map(function (item) { return item.employeeId; })).toEqual([4]);
  });
  it('requires a bulk review, rejects descendants as targets and reports partial writes precisely', async function () {
    const fixture = TestBed.createComponent(ApprovalHierarchyComponent); const component = fixture.componentInstance; await component.load();
    component.sourceId = 2; expect(component.targets.map(function (item) { return item.employeeId; })).not.toContain(6);
    component.targetId = 3; component.reviewBulk(); expect(component.bulkReview()?.length).toBe(5); expect(service.manager).not.toHaveBeenCalled();
    let calls = 0;
    service.manager.mockImplementation(function () { calls++; return calls === 2 ? throwError(function () { return new HttpErrorResponse({ status: 400, error: { message: 'Manager changed' } }); }) : of(undefined); });
    await component.reassign(); expect(service.manager).toHaveBeenCalledTimes(2); expect(component.notice()).toContain('1 of 5'); expect(component.error()).toContain('E Employee: Manager changed'); expect(component.bulkReview()).toBeNull();
  });
  it('does not overwrite reporting lines changed after bulk review', async function () {
    const fixture = TestBed.createComponent(ApprovalHierarchyComponent); const component = fixture.componentInstance; await component.load();
    component.sourceId = 2; component.targetId = 3; component.reviewBulk(); data[3].reportingManagerId = 1;
    await component.reassign(); expect(service.manager).not.toHaveBeenCalled(); expect(component.error()).toContain('Reporting lines changed');
  });
  it('shows load failures rather than an empty organisation and supports retry', async function () {
    service.employees.mockReturnValueOnce(throwError(function () { return new HttpErrorResponse({ status: 0 }); }));
    const fixture = TestBed.createComponent(ApprovalHierarchyComponent); fixture.detectChanges(); await fixture.whenStable(); fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[role="alert"]').textContent).toContain('Cannot connect'); expect(fixture.nativeElement.querySelector('.org-chart')).toBeNull();
    await fixture.componentInstance.load(); fixture.detectChanges(); expect(fixture.nativeElement.querySelector('.org-chart')).not.toBeNull();
  });
});
