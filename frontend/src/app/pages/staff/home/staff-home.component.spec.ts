import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Observable, of, throwError } from 'rxjs';
import { StaffHomeComponent } from './staff-home.component';
import { AllowanceCardComponent } from './allowance-card.component';
import { StaffDashboardService } from '../../../services/staff-dashboard.service';
import type { StaffDashboard, HomeHoliday } from '../../../models/staff-dashboard.model';

// 样例仅用于测试，不写入真实数据库或页面服务。
// Fixtures are test-only and never enter the real database or page service.
const dashboard: StaffDashboard = {
  fullName: 'Alex Liao', jobTitle: 'Developer', designationName: 'Professional',
  allowance: { remainingBudget: 800, totalBudget: 2000, remainingDays: 6.5, totalDays: 10 },
  applications: [
    { courseId: 1, courseCode: 'CRS-' + String(1).padStart(6, '0'), applicationNumber: 'APP-' + String(1).padStart(6, '0'), applicationId: 1, courseName: 'Spanning course', status: 'APPROVED', startDate: '2026-10-02', startTime: '09:00:00', duration: 5 },
    { courseId: 1, courseCode: 'CRS-' + String(1).padStart(6, '0'), applicationNumber: 'APP-' + String(2).padStart(6, '0'), applicationId: 2, courseName: 'Half day', status: 'UPDATED', startDate: '2026-10-07', startTime: '13:00:00', duration: 0.5 },
    { courseId: 1, courseCode: 'CRS-' + String(1).padStart(6, '0'), applicationNumber: 'APP-' + String(3).padStart(6, '0'), applicationId: 3, courseName: 'Withdrawn course', status: 'DELETED', startDate: '2026-10-08', startTime: '09:00:00', duration: 1 }
  ],
  claims: []
};
class DashboardStub {
  fail = false;
  // 模拟首页独立加载失败，不影响假期接口。
  // Simulate a dashboard failure independently of the holiday endpoint.
  getDashboard(): Observable<StaffDashboard> {
    if (this.fail) return throwError(function () { return new Error('Unavailable'); });
    return of(dashboard);
  }
  // 返回跨月测试所需假期，真实服务仍从 API 读取。
  // Return holidays for calendar tests; the real service continues to read the API.
  getHolidays(): Observable<HomeHoliday[]> {
    return of([{ holidayId: 1, holidayName: 'Test holiday', holidayStartDate: '2026-10-05', holidayDuration: 1 }]);
  }
}

describe('Staff home', function () {
  let service: DashboardStub;
  // 各测试使用独立服务替身和空路由配置。
  // Give each test an isolated service stub and an empty router configuration.
  beforeEach(function () {
    service = new DashboardStub();
    TestBed.configureTestingModule({ imports: [StaffHomeComponent], providers: [provideRouter([]), { provide: StaffDashboardService, useValue: service }] });
  });

  // 课程跨周末和假期时，只显示真正的培训日期；半天只占一天。
  // Show actual session dates across weekends/holidays and keep half-day training on one date.
  it('builds a Monday-first calendar and excludes non-training days', function () {
    const page = TestBed.createComponent(StaffHomeComponent).componentInstance;
    page.month.set('2026-10-01'); page.loadHolidays();
    const days = new Map();
    for (const day of page.calendarDays) days.set(day.key, day);
    expect(page.calendarDays[0].key).toBe('2026-09-28');
    expect(page.calendarDays.length).toBe(35);
    expect(days.get('2026-10-02').events[0].kind).toBe('approved');
    expect(days.get('2026-10-03').events.length).toBe(0);
    expect(days.get('2026-10-05').events.length).toBe(1);
    expect(days.get('2026-10-05').events[0].kind).toBe('holiday');
    expect(days.get('2026-10-06').events[0].name).toBe('Spanning course');
    expect(days.get('2026-10-07').events[0].kind).toBe('pending');
    expect(days.get('2026-10-07').events[0].detail).toContain('Half day');
    expect(days.get('2026-10-08').events.length).toBe(0);
    expect(page.monthlyCourses).toBe(2);
  });

  // 当日全部记录分页显示，关闭或 Escape 返回原日历，空白日期不打开。
  // Paginate all daily events, return to the calendar on Close/Escape and ignore empty dates.
  it('opens day and holiday details in a modal with pagination and focus restoration', function () {
    const fixture = TestBed.createComponent(StaffHomeComponent); const page = fixture.componentInstance;
    page.month.set('2026-10-01'); page.loadHolidays();
    page.data.set({...dashboard, applications: Array.from({length: 7}, function (_, i) {
      return {...dashboard.applications[0], applicationId:i + 1, courseName:'Course ' + (i + 1)};
    })});
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    const trigger = root.querySelector<HTMLButtonElement>('[data-date="2026-10-06"] .date-trigger')!;
    trigger.focus(); trigger.click(); fixture.detectChanges();
    let dialog = root.querySelector<HTMLDialogElement>('dialog[open]')!;
    expect(dialog).not.toBeNull();
    expect(dialog.querySelectorAll('article').length).toBe(5);
    dialog.querySelector<HTMLButtonElement>('[aria-label="Page 2"]')!.click(); fixture.detectChanges();
    expect(dialog.querySelectorAll('article').length).toBe(2);
    dialog.dispatchEvent(new Event('cancel', {cancelable:true})); fixture.detectChanges();
    expect(root.querySelector('dialog')).toBeNull(); expect(document.activeElement).toBe(trigger);
    expect(page.month()).toBe('2026-10-01');
    root.querySelector<HTMLElement>('[data-date="2026-10-05"]')!.click(); fixture.detectChanges();
    dialog = root.querySelector<HTMLDialogElement>('dialog[open]')!;
    expect(dialog.textContent).toContain('Test holiday'); expect(page.dayPage()).toBe(1);
    dialog.querySelector<HTMLButtonElement>('button.close')!.click(); fixture.detectChanges();
    expect(page.selectedDay()).toBeNull();
    root.querySelector<HTMLElement>('[data-date="2026-10-03"]')!.click(); fixture.detectChanges();
    expect(root.querySelector('dialog')).toBeNull();
  });

  // 月份导航支持跨年，Today 返回新加坡当前月。
  // Support year boundaries and return Today to the current Singapore month.
  it('navigates months across years', function () {
    const page = TestBed.createComponent(StaffHomeComponent).componentInstance;
    page.month.set('2026-12-01'); page.changeMonth(1);
    expect(page.month()).toBe('2027-01-01');
    page.changeMonth(-1); expect(page.month()).toBe('2026-12-01');
    page.goToToday(); expect(page.month()).toBe(page.today.slice(0, 7) + '-01');
  });

  // 已支付金额按支付年份统计，不将批准金额或往年支付混入。
  // Sum reimbursements by payment year, excluding unpaid approvals and earlier years.
  it('counts statuses and reimbursed money accurately', function () {
    const page = TestBed.createComponent(StaffHomeComponent).componentInstance;
    page.data.set({ ...dashboard, claims: [
      { courseId: 1, courseCode: 'CRS-000001', claimNumber: 'CLM-' + String(1).padStart(6, '0'), claimId: 1, courseName: 'A', status: 'REIMBURSED', amount: 100.1, reimbursedAt: page.year + '-01-01T10:00:00' },
      { courseId: 1, courseCode: 'CRS-000001', claimNumber: 'CLM-' + String(2).padStart(6, '0'), claimId: 2, courseName: 'B', status: 'REIMBURSED', amount: 50.2, reimbursedAt: page.year + '-02-01T10:00:00' },
      { courseId: 1, courseCode: 'CRS-000001', claimNumber: 'CLM-' + String(3).padStart(6, '0'), claimId: 3, courseName: 'C', status: 'REIMBURSED', amount: 700, reimbursedAt: (page.year - 1) + '-02-01T10:00:00' },
      { courseId: 1, courseCode: 'CRS-000001', claimNumber: 'CLM-' + String(4).padStart(6, '0'), claimId: 4, courseName: 'D', status: 'APPROVED', amount: 300, reimbursedAt: null }
    ] });
    expect(page.reimbursedThisYear).toBe(150.3);
    expect(page.applicationCount(['APPLIED', 'UPDATED'])).toBe(1);
    expect(page.claimCount('APPROVED')).toBe(1);
  });

  // 余额图位于日历下方；状态图例、交互与失败重试可用。
  // Keep rings below the calendar and verify legends, interactions and retry behavior.
  it('renders the requested layout and recovers from load failure', async function () {
    service.fail = true;
    const fixture = TestBed.createComponent(StaffHomeComponent);
    fixture.detectChanges(); await fixture.whenStable();
    expect(fixture.nativeElement.querySelector('[role="alert"]')).not.toBeNull();
    service.fail = false; fixture.componentInstance.loadDashboard();
    fixture.detectChanges(); await fixture.whenStable();
    const element: HTMLElement = fixture.nativeElement;
    expect(element.querySelector('h1')!.textContent).toContain('Alex Liao');
    expect(element.querySelectorAll('app-allowance-card').length).toBe(2);
    expect(element.querySelector('.calendar-legend')!.textContent).toContain('Public holiday');
    expect(element.innerHTML.indexOf('class="overview"')).toBeLessThan(element.innerHTML.indexOf('class="balances"'));
    expect(element.textContent).not.toContain('Healthy');
    expect(element.textContent).not.toContain('Getting low');
    expect(element.querySelector('a[href="/staff/applications"]')).not.toBeNull();
    expect(element.querySelector('a[href="/staff/claims"]')).not.toBeNull();
    expect(element.querySelector('#home-claims')).toBeNull();
  });

  // 零总额不产生 NaN，管理员调高余额时不显示负数已用额度。
  // Avoid NaN for zero totals and negative usage after an admin increases the remaining allowance.
  it('handles zero and adjusted allowance totals', function () {
    const card = new AllowanceCardComponent();
    card.total = 0; card.remaining = 0;
    expect(card.ringBackground).not.toContain('NaN');
    card.total = 100; card.remaining = 150;
    expect(card.used).toBeNull(); expect(card.ringBackground).toContain('100%');
    card.remaining = 40; expect(card.used).toBe(60);
  });
});

// 测试 DOM 不实现原生模态交互，只模拟打开和关闭状态。
// Simulate native open/close state because the test DOM does not implement modal interaction.
beforeAll(function () {
  HTMLDialogElement.prototype.showModal = function () { this.setAttribute('open', ''); };
  HTMLDialogElement.prototype.close = function () { this.removeAttribute('open'); };
});
