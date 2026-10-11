import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Observable, of, Subject, throwError } from 'rxjs';
import { ManagerHomeComponent } from './manager-home.component';
import { ManagerDashboardService } from '../../../services/manager-dashboard.service';
import type { ManagerDashboard, TeamTraining } from '../../../models/manager-dashboard.model';
import type { HomeHoliday } from '../../../models/staff-dashboard.model';

// 所有示例只用于测试，不写入真实数据库或生产页面。
// All fixtures are test-only and never enter the database or production page.
function training(id: number, startDate = '2026-10-06', status: TeamTraining['status'] = 'APPROVED'): TeamTraining {
  return { courseId: 1, courseCode: 'CRS-' + String(1).padStart(6, '0'), applicationNumber: 'APP-' + String(id).padStart(6, '0'), employeeNumber: 'EMP-' + String(id).padStart(6, '0'), applicationId: id, employeeId: id, employeeName: 'Employee ' + id, courseName: 'Java', status,
    startDate, endDate: startDate, startTime: '09:00:00', duration: 1 };
}
class DashboardStub {
  response: Observable<ManagerDashboard> = of({ fullName: 'Alex Liao', pendingClaims: 4, applications: [] });
  holidayResponse: Observable<HomeHoliday[]> = of([]);
  // 替换响应以模拟加载、空记录和失败。
  // Replace responses to simulate loading, empty records and failures.
  getDashboard(): Observable<ManagerDashboard> { return this.response; }
  // 假期响应独立控制，以验证过期请求处理。
  // Control holiday responses independently to verify stale-request handling.
  getHolidays(): Observable<HomeHoliday[]> { return this.holidayResponse; }
}

describe('Manager Home', function () {
  let service: DashboardStub;
  beforeEach(function () {
    service = new DashboardStub();
    TestBed.configureTestingModule({ imports: [ManagerHomeComponent], providers: [provideRouter([]), { provide: ManagerDashboardService, useValue: service }] });
  });

  // 统计按申请而不是课程去重，近期窗口包含今天和第29天，不包含第30天。
  // Count applications rather than distinct courses and include today through day 29, excluding day 30.
  it('counts pending states and bounds upcoming approved training to thirty days', function () {
    const page = TestBed.createComponent(ManagerHomeComponent).componentInstance;
    function offset(days: number): string {
      const date = new Date(page.today + 'T12:00:00'); date.setDate(date.getDate() + days);
      return date.getFullYear() + '-' + String(date.getMonth() + 1).padStart(2, '0') + '-' + String(date.getDate()).padStart(2, '0');
    }
    page.data.set({ fullName: 'Alex', pendingClaims: 2, applications: [training(1, offset(0)), training(2, offset(0)), training(3, offset(29)),
      training(4, offset(30)), training(5, offset(-1)), training(6, offset(0), 'APPLIED'), training(7, offset(0), 'UPDATED'),
      training(8, offset(0), 'CANCELLED'), training(9, offset(0), 'COMPLETED')] });
    expect(page.pendingApplications).toBe(2);
    expect(page.upcomingTraining.map(function (item) { return item.applicationId; })).toEqual([1, 2, 3]);
  });

  // 跨周末课程跳过周末和假期，半天课程只显示一次，并保留员工姓名。
  // Spanning courses skip weekends and holidays; half-day training appears once with the employee's name.
  it('renders working training dates and half-day sessions on a Monday-first calendar', function () {
    service.holidayResponse = of([{ holidayId: 1, holidayName: 'Holiday', holidayStartDate: '2026-10-05', holidayDuration: 1 }]);
    const page = TestBed.createComponent(ManagerHomeComponent).componentInstance; page.month.set('2026-10-01'); page.loadHolidays();
    page.data.set({ fullName: 'Alex', pendingClaims: 0, applications: [
      { ...training(1, '2026-10-02'), endDate: '2026-10-06', duration: 5 },
      { ...training(2, '2026-10-07', 'UPDATED'), duration: 0.5 }, training(3, '2026-10-08', 'DELETED'), training(4, '2026-10-08', 'REJECTED')
    ] });
    const days = new Map(); for (const day of page.calendarDays) days.set(day.key, day);
    expect(page.calendarDays[0].key).toBe('2026-09-28'); expect(page.calendarDays.length).toBe(35);
    expect(days.get('2026-10-02').events[0].name).toContain('Employee 1');
    expect(days.get('2026-10-03').events).toEqual([]); expect(days.get('2026-10-04').events).toEqual([]);
    expect(days.get('2026-10-05').events[0].kind).toBe('holiday'); expect(days.get('2026-10-05').events.length).toBe(1);
    expect(days.get('2026-10-06').events[0].kind).toBe('approved');
    expect(days.get('2026-10-07').events[0].kind).toBe('pending'); expect(days.get('2026-10-07').events[0].detail).toContain('Half day');
    expect(days.get('2026-10-08').events).toEqual([]);
  });

  // 近期列表和日期详情均使用页码，改变月份不能重置近期列表。
  // Paginate both upcoming and daily details, and keep upcoming pagination independent of calendar navigation.
  it('paginates team records and limits busy calendar cells to two event buttons', async function () {
    const fixture = TestBed.createComponent(ManagerHomeComponent); const page = fixture.componentInstance;
    const records: TeamTraining[] = []; for (let id = 1; id <= 7; id++) records.push(training(id, page.today));
    page.data.set({ fullName: 'Alex', pendingClaims: 0, applications: records });
    fixture.detectChanges(); await fixture.whenStable();
    const element: HTMLElement = fixture.nativeElement;
    expect(element.querySelectorAll('.upcoming-list tbody tr').length).toBe(5);
    element.querySelector<HTMLButtonElement>('nav[aria-label="Upcoming team training pagination"] [aria-label="Page 2"]')!.click(); fixture.detectChanges();
    expect(page.currentUpcomingPage).toBe(2); expect(page.visibleUpcoming[0].applicationId).toBe(6);
    page.changeMonth(1); expect(page.currentUpcomingPage).toBe(2);
    page.month.set('2026-10-01'); page.loadHolidays();
    for (const record of records) { record.startDate = '2026-10-06'; record.endDate = '2026-10-06'; }
    fixture.detectChanges();
    const day = element.querySelector('.day[data-date="2026-10-06"]')!;
    expect(day.querySelectorAll('.event').length).toBe(2); expect(day.querySelector('.more')!.textContent).toContain('+5 more');
    day.querySelector<HTMLButtonElement>('.more')!.click(); fixture.detectChanges();
    expect(page.selectedEvents.length).toBe(7); expect(page.visibleDayEvents.length).toBe(5);
    expect(element.querySelector('dialog[open]')).not.toBeNull();
    element.querySelector<HTMLButtonElement>('nav[aria-label="Daily events pagination"] [aria-label="Page 2"]')!.click(); fixture.detectChanges();
    expect(page.visibleDayEvents.length).toBe(2);
  });

  // 不把未加载或失败伪装成零申请，并始终保留页面结构和有效导航。
  // Never disguise loading or failure as zero applications; retain layout and valid navigation.
  it('keeps loading, failure and empty results distinct and restores data on retry', async function () {
    const pending = new Subject<ManagerDashboard>(); service.response = pending;
    const fixture = TestBed.createComponent(ManagerHomeComponent); fixture.detectChanges(); await fixture.whenStable();
    const element: HTMLElement = fixture.nativeElement;
    expect(element.querySelectorAll('.stat').length).toBe(3); expect(element.querySelector('.stat strong')!.textContent).toBe('—');
    expect(element.querySelector('table')!.textContent).toContain('Loading');
    pending.error(new Error('Offline')); fixture.detectChanges();
    expect(element.querySelector('[role="alert"]')).not.toBeNull(); expect(element.textContent).not.toContain('No approved training');
    service.response = of({ fullName: 'Alex Liao', pendingClaims: 0, applications: [] }); fixture.componentInstance.loadDashboard(); fixture.detectChanges();
    expect(element.querySelector('.stat strong')!.textContent).toBe('0'); expect(element.textContent).toContain('No approved training');
    expect(element.querySelector('a[href="/staff/manager/application-approvals"]')).not.toBeNull();
    expect(element.querySelector('a[href="/staff/manager/claim-approvals"]')).not.toBeNull();
    expect(element.querySelector('a[href="/staff/manager/team-training"]')).not.toBeNull();
    expect(element.querySelector('app-allowance-card')).toBeNull();
  });

  // 取消旧月请求，避免晚到假期覆盖新月；失败时暂停日历培训显示。
  // Cancel the old month's request and withhold calendar training after a holiday failure.
  it('ignores stale holiday results and recovers safely after holiday failure', function () {
    const stale = new Subject<HomeHoliday[]>(); service.holidayResponse = stale;
    const page = TestBed.createComponent(ManagerHomeComponent).componentInstance;
    const current = new Subject<HomeHoliday[]>(); service.holidayResponse = current; page.changeMonth(1);
    stale.next([{ holidayId: 1, holidayName: 'Stale', holidayStartDate: '2026-10-06', holidayDuration: 1 }]);
    expect(page.holidays()).toEqual([]); expect(page.holidayLoading()).toBe(true);
    current.error(new Error('Offline')); page.month.set('2026-10-01');
    page.data.set({ fullName: 'Alex', pendingClaims: 0, applications: [training(1)] });
    for (const day of page.calendarDays) expect(day.events).toEqual([]);
    service.holidayResponse = of([]); page.loadHolidays();
    page.selectDay('2026-10-06'); expect(page.selectedEvents.length).toBe(1);
  });

  // 月份切换正确跨年，Today 恢复新加坡当前月份。
  // Navigate across years correctly and restore Singapore's current month with Today.
  it('navigates across year boundaries and resets the selected day', function () {
    const page = TestBed.createComponent(ManagerHomeComponent).componentInstance;
    page.month.set('2026-12-01'); page.selectDay('2026-12-01'); page.changeMonth(1);
    expect(page.month()).toBe('2027-01-01'); expect(page.selectedDay()).toBeNull();
    page.goToToday(); expect(page.month()).toBe(page.today.slice(0, 7) + '-01');
  });
});

// 测试 DOM 不实现原生模态交互，只模拟打开和关闭状态。
// Simulate native open/close state because the test DOM does not implement modal interaction.
beforeAll(function () {
  HTMLDialogElement.prototype.showModal = function () { this.setAttribute('open', ''); };
  HTMLDialogElement.prototype.close = function () { this.removeAttribute('open'); };
});
