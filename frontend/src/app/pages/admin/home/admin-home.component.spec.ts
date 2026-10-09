import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Subject } from 'rxjs';
import { AdminHomeComponent } from './admin-home.component';
import { AdminHomeService } from '../../../services/admin-home.service';
import type { AdminHome } from '../../../models/admin-home.model';

class HomeStub {
  requests: Subject<AdminHome>[] = [];
  // 为每次刷新提供独立响应，以验证失败和重试状态。
  // Supply independent responses for each refresh to verify failure and retry states.
  getHome() { const response = new Subject<AdminHome>(); this.requests.push(response); return response; }
}
// 只供测试的汇总数据，不会进入实际页面或数据库。
// Test-only summary data never enters the live page or database.
function fixtureData(): AdminHome {
  return { fullName: 'Alex Liao', today: '2030-01-03',
    summary: { employees: 3, activeCourses: 2, openBatches: 1, pendingApplications: 4, claimsAwaitingReimbursement: 2 },
    budget: { remaining: 400, referenceEntitlement: 1000, allocatedEmployees: 1 },
    alerts: { missingReportingManager: 1, missingBalance: 2, nextYearHolidaysMissing: true, batchesStartingSoon: 1 },
    activities: [] };
}
describe('Admin Home', function () {
  let service: HomeStub;
  beforeEach(function () {
    service = new HomeStub();
    TestBed.configureTestingModule({ imports: [AdminHomeComponent], providers: [provideRouter([]), { provide: AdminHomeService, useValue: service }] });
  });
  it('shows real summary fields, truthful budget labels and working management destinations', function () {
    const fixture = TestBed.createComponent(AdminHomeComponent); fixture.detectChanges();
    service.requests[0].next(fixtureData()); fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    expect(root.textContent).toContain('Welcome back, Alex');
    expect(root.querySelectorAll('.stat').length).toBe(5);
    expect(root.textContent).toContain('Training budget (SGD)');
    expect(root.textContent).not.toContain('Used / Reserved');
    expect(root.textContent).toContain('No public holidays set for 2031');
    expect(root.querySelector<HTMLAnchorElement>('.stat a')!.getAttribute('href')).toBe('/admin/employees');
    expect(fixture.componentInstance.alertCount).toBe(4);
    expect(fixture.componentInstance.percentage).toBe(40);
  });
  it('paginates activity ten at a time using numbered pages', function () {
    const fixture = TestBed.createComponent(AdminHomeComponent); fixture.detectChanges();
    const data = fixtureData();
    for (let i = 1; i <= 11; i++) data.activities.push({ key: String(i), occurredAt: '2030-01-03T10:00:00', kind: 'APPLICATION', description: 'Event ' + i });
    service.requests[0].next(data); fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    expect(root.querySelectorAll('.activity-table tbody tr').length).toBe(10);
    root.querySelector<HTMLButtonElement>('button[aria-label="Page 2"]')!.click(); fixture.detectChanges();
    expect(root.querySelectorAll('.activity-table tbody tr').length).toBe(1);
    expect(root.querySelector('.activity-table')!.textContent).toContain('Event 11');
  });
  it('keeps load failures separate from zero counts and supports retry', function () {
    const fixture = TestBed.createComponent(AdminHomeComponent); fixture.detectChanges();
    service.requests[0].error(new Error('offline')); fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    expect(root.querySelector('[role="alert"]')).not.toBeNull();
    expect(root.querySelectorAll('.stat').length).toBe(0);
    root.querySelector<HTMLButtonElement>('.notice button')!.click(); fixture.detectChanges();
    service.requests[1].next(fixtureData()); fixture.detectChanges();
    expect(root.querySelectorAll('.stat').length).toBe(5);
  });
  it('handles no reference and excess balances without changing actual amounts', function () {
    const fixture = TestBed.createComponent(AdminHomeComponent); fixture.detectChanges();
    const data = fixtureData(); data.budget.referenceEntitlement = 0; data.budget.remaining = 0;
    service.requests[0].next(data); fixture.detectChanges();
    expect(fixture.componentInstance.percentage).toBe(0);
    expect(fixture.nativeElement.textContent).toContain('No training budget available.');
    fixture.componentInstance.data.set({ ...data, budget: { referenceEntitlement: 1000, remaining: 1200, allocatedEmployees: 1 } });
    fixture.detectChanges();
    expect(fixture.componentInstance.percentage).toBe(100);
    expect(fixture.nativeElement.textContent).toContain('120% remaining');
    expect(fixture.nativeElement.textContent).toContain('$1,200');
  });
  // 日期与类型排序覆盖完整记录集，重置页码且只显示当前列的方向箭头。
  // Sort all records by date or displayed type, reset paging and show only the active arrow.
  it('sorts the activity table by date and displayed type across pages', function () {
    const fixture = TestBed.createComponent(AdminHomeComponent); fixture.detectChanges();
    const data = fixtureData();
    for (let i = 1; i <= 11; i++) data.activities.push({ key: String(i), occurredAt: '2030-01-' + String(i).padStart(2, '0') + 'T10:00:00', kind: i === 1 ? 'PAYMENT' : 'REJECTED', description: 'Event ' + i });
    service.requests[0].next(data); fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    expect(root.querySelector('tbody tr')!.textContent).toContain('Event 11');
    expect(root.querySelector('th[sortKey="occurredAt"]')!.getAttribute('aria-sort')).toBe('descending');
    root.querySelector<HTMLButtonElement>('button[aria-label="Page 2"]')!.click(); fixture.detectChanges();
    root.querySelector<HTMLButtonElement>('th[sortKey="occurredAt"] button')!.click(); fixture.detectChanges();
    expect(fixture.componentInstance.currentPage).toBe(1);
    expect(root.querySelector('tbody tr')!.textContent).toContain('Event 1');
    root.querySelector<HTMLButtonElement>('th[sortKey="kind"] button')!.click(); fixture.detectChanges();
    expect(root.querySelector('tbody tr')!.textContent).toContain('Reimbursed');
    expect(root.querySelectorAll('thead svg').length).toBe(1);
    expect(root.querySelector('th[sortKey="occurredAt"]')!.getAttribute('aria-sort')).toBe('none');
    root.querySelector<HTMLButtonElement>('th[sortKey="kind"] button')!.click(); fixture.detectChanges();
    expect(root.querySelector('tbody tr')!.textContent).toContain('Rejected');
  });

});
