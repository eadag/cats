import { PaginationComponent } from '../../../components/pagination/pagination.component';
import { LIST_PAGE_SIZE } from '../../../components/pagination/pagination.config';
import { CalendarDayDialogComponent } from '../../../components/calendar-day-dialog/calendar-day-dialog.component';
import { IconComponent } from '../../../components/icon/icon.component';
import { RetryButtonComponent } from '../../../components/retry-button/retry-button.component';
import { Component, DestroyRef, inject, signal } from '@angular/core';
import { CurrencyPipe, DatePipe } from '@angular/common';
import { AllowanceCardComponent } from './allowance-card.component';
import { RouterLink } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subscription } from 'rxjs';
import { StaffDashboardService } from '../../../services/staff-dashboard.service';
import type { StaffDashboard, HomeHoliday, CalendarDay, CalendarEvent } from '../../../models/staff-dashboard.model';

// 只读首页：课程日历与汇总在上，剩余额度环形图在下。
// Read-only home: calendar and summaries above the remaining-allowance rings.
@Component({
  selector: 'app-staff-home', standalone: true,
  imports: [PaginationComponent, CalendarDayDialogComponent, IconComponent, RetryButtonComponent, CurrencyPipe, DatePipe, RouterLink, AllowanceCardComponent],
  templateUrl: './staff-home.component.html', styleUrl: './staff-home.component.scss'
})
export class StaffHomeComponent {
  private readonly service = inject(StaffDashboardService);
  private readonly destroyRef = inject(DestroyRef);
  private holidayRequest?: Subscription;
  private dashboardRequest?: Subscription;
  readonly today = this.singaporeToday();
  readonly year = Number(this.today.slice(0, 4));
  readonly month = signal(this.today.slice(0, 7) + '-01');
  readonly data = signal<StaffDashboard | null>(null);
  readonly holidays = signal<HomeHoliday[]>([]);
  readonly loading = signal(true);
  readonly holidayLoading = signal(false);
  readonly error = signal('');
  readonly holidayError = signal('');
  readonly selectedDay = signal<string | null>(null);
  readonly dayPage = signal(1);
  readonly pageSize = LIST_PAGE_SIZE;
  readonly weekdays = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'];
  readonly applicationGroups = [
    { label: 'Pending', kind: 'pending', statuses: ['APPLIED', 'UPDATED'] },
    { label: 'Approved', kind: 'approved', statuses: ['APPROVED'] },
    { label: 'Completed', kind: 'completed', statuses: ['COMPLETED'] },
    { label: 'Rejected', kind: 'rejected', statuses: ['REJECTED'] },
    { label: 'Cancelled', kind: 'cancelled', statuses: ['CANCELLED'] },
    { label: 'Withdrawn', kind: 'cancelled', statuses: ['DELETED'] }
  ];
  readonly claimGroups = [
    { label: 'Submitted', kind: 'pending', status: 'SUBMITTED' },
    { label: 'Approved', kind: 'approved', status: 'APPROVED' },
    { label: 'Reimbursed', kind: 'reimbursed', status: 'REIMBURSED' },
    { label: 'Rejected', kind: 'rejected', status: 'REJECTED' },
    { label: 'Withdrawn', kind: 'cancelled', status: 'WITHDRAWN' }
  ];

  // 首次进入首页时读取个人资料与当前月假期，两部分可独立重试。
  // Load personal data and current-month holidays independently so each can be retried.
  constructor() { this.loadDashboard(); this.loadHolidays(); }

  // 统一使用新加坡日期，避免浏览器时区使 Today 指向前一天。
  // Use Singapore's date so the browser timezone cannot move Today to the previous day.
  private singaporeToday(): string {
    const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Singapore', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date());
    const values: Record<string, string> = {};
    for (const part of parts) values[part.type] = part.value;
    return values['year'] + '-' + values['month'] + '-' + values['day'];
  }

  // 日期按本地中午构造，只用于日历运算，不将无时区日期当作 UTC 时间。
  // Construct dates at local noon for calendar arithmetic without interpreting date-only values as UTC instants.
  private date(value: string): Date { return new Date(value + 'T12:00:00'); }

  // 将日历日期转换为接口使用的 ISO 日期字符串。
  // Format a calendar date as the ISO date string used by the API.
  private key(value: Date): string {
    return value.getFullYear() + '-' + String(value.getMonth() + 1).padStart(2, '0') + '-' + String(value.getDate()).padStart(2, '0');
  }

  // 读取真实汇总；失败时显示错误，不将失败伪装成零记录。
  // Load real summaries and report failures rather than disguising them as zero records.
  loadDashboard(): void {
    this.dashboardRequest?.unsubscribe();
    this.loading.set(true); this.error.set('');
    const page = this;
    this.dashboardRequest = this.service.getDashboard().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: function (data) { page.data.set(data); page.loading.set(false); },
      error: function () { page.error.set('Unable to load your dashboard. Please try again.'); page.loading.set(false); }
    });
  }

  // 周一作为每周第一天，补齐月初与月末所在周。
  // Start each week on Monday and include the weeks containing the month's first and last dates.
  get visibleDates(): Date[] {
    const first = this.date(this.month());
    const last = new Date(first.getFullYear(), first.getMonth() + 1, 0, 12);
    const start = new Date(first); start.setDate(1 - (first.getDay() + 6) % 7);
    const count = Math.ceil(((first.getDay() + 6) % 7 + last.getDate()) / 7) * 7;
    const result: Date[] = [];
    for (let i = 0; i < count; i++) { const day = new Date(start); day.setDate(start.getDate() + i); result.push(day); }
    return result;
  }

  // 切换月份时取消旧请求，防止旧月份假期覆盖新月份。
  // Cancel the previous request on month changes so stale holidays cannot overwrite the new month.
  loadHolidays(): void {
    this.holidayRequest?.unsubscribe(); this.holidays.set([]);
    this.holidayError.set(''); this.holidayLoading.set(true); this.selectedDay.set(null); this.dayPage.set(1);
    const dates = this.visibleDates; const page = this;
    this.holidayRequest = this.service.getHolidays(this.key(dates[0]), this.key(dates[dates.length - 1]))
      .pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: function (items) { page.holidays.set(items); page.holidayLoading.set(false); },
        error: function () { page.holidayError.set('Public holidays could not be loaded. Calendar dates may be incomplete.'); page.holidayLoading.set(false); }
      });
  }

  // 前后翻月，不依赖当前月份天数，支持十二月与一月之间切换。
  // Navigate months independently of month length, including December/January transitions.
  changeMonth(offset: number): void {
    const date = this.date(this.month()); date.setMonth(date.getMonth() + offset);
    this.month.set(this.key(date)); this.loadHolidays();
  }

  // 返回今天所在月份。
  // Return to the month containing today.
  goToToday(): void { this.month.set(this.today.slice(0, 7) + '-01'); this.loadHolidays(); }

  // 日历跨度包含首尾；半天课程仅占开始日期。
  // Calendar duration includes both endpoints; a half-day course occupies its start date only.
  private endDate(start: string, duration: number): string {
    const end = this.date(start); end.setDate(end.getDate() + Math.max(1, Math.ceil(duration)) - 1); return this.key(end);
  }

  // 将状态转换为用户可读文字，待审批状态合并显示。
  // Convert statuses to readable labels and group both pending states.
  statusLabel(status: string): string {
    if (status === 'APPLIED' || status === 'UPDATED') return 'Pending';
    if (status === 'DELETED') return 'Withdrawn';
    return status.charAt(0) + status.slice(1).toLowerCase();
  }

  // 日历颜色依状态决定，同时保留文字说明，不只依靠颜色辨认。
  // Choose calendar colors by status and retain text labels rather than relying on color alone.
  private kind(status: string): string { return this.statusLabel(status).toLowerCase(); }

  // 显示真实课程与假期；周末和假期不显示培训课时，撤回记录不作为日程。
  // Render real courses and holidays; omit training sessions on weekends/holidays and omit withdrawn records.
  get calendarDays(): CalendarDay[] {
    const result: CalendarDay[] = [];
    for (const date of this.visibleDates) {
      const key = this.key(date); const weekend = date.getDay() === 0 || date.getDay() === 6;
      const events: CalendarEvent[] = [];
      for (const holiday of this.holidays()) {
        if (key >= holiday.holidayStartDate && key <= this.endDate(holiday.holidayStartDate, holiday.holidayDuration)) {
          events.push({ key: 'holiday-' + holiday.holidayId, name: holiday.holidayName, kind: 'holiday', label: 'Public holiday', detail: holiday.holidayName + ' · Public holiday · ' + key });
        }
      }
      if (!weekend && events.length === 0 && !this.holidayLoading()) {
        for (const application of this.data()?.applications ?? []) {
          if (application.status !== 'DELETED' && key >= application.startDate && key <= this.endDate(application.startDate, application.duration)) {
            const label = this.statusLabel(application.status);
            events.push({ key: 'application-' + application.applicationId, name: application.courseName, kind: this.kind(application.status), label,
              detail: application.courseCode + ' · ' + application.applicationNumber + ' · ' + application.courseName + ' · ' + label + ' · ' + application.startDate + ' to ' + this.endDate(application.startDate, application.duration) + ' · Starts ' + application.startTime.slice(0, 5) + (application.duration % 1 !== 0 && key === this.endDate(application.startDate, application.duration) ? ' · Half day' : '') });
          }
        }
      }
      result.push({ key, day: date.getDate(), inMonth: key.slice(0, 7) === this.month().slice(0, 7), weekend, today: key === this.today, events });
    }
    return result;
  }

  // 仅对有记录的日期打开详情，新的日期从第一页开始。
  // Open details only for populated dates, starting each new selection on page one.
  selectDay(key: string): void {
    for (const day of this.calendarDays) {
      if (day.key === key && day.events.length) {
        this.selectedDay.set(key); this.dayPage.set(1); return;
      }
    }
  }

  // 读取当前日期的全部课程与假期，不遗漏格子中未展示的记录。
  // Read every course and holiday on the selected date, including events hidden in the cell.
  get selectedEvents(): CalendarEvent[] {
    for (const day of this.calendarDays) if (day.key === this.selectedDay()) return day.events;
    return [];
  }

  // 当日记录采用页码分页，避免长列表挤占整个弹窗。
  // Paginate daily records rather than stretching the modal into a long list.
  get visibleDayEvents(): CalendarEvent[] {
    const start = (this.dayPage() - 1) * this.pageSize;
    return this.selectedEvents.slice(start, start + this.pageSize);
  }

  // 统计与当前月份相交的申请数，跨月课程只计一次。
  // Count applications overlapping the selected month, counting each spanning course once.
  get monthlyCourses(): number {
    const first = this.date(this.month());
    const end = this.key(new Date(first.getFullYear(), first.getMonth() + 1, 0, 12));
    let count = 0;
    for (const item of this.data()?.applications ?? []) {
      if (item.status !== 'DELETED' && item.startDate <= end && this.endDate(item.startDate, item.duration) >= this.month()) count++;
    }
    return count;
  }

  // 按指定状态汇总全部个人申请，与日历月份筛选无关。
  // Count personal applications by status independently of the calendar month.
  applicationCount(statuses: string[]): number {
    let count = 0; for (const item of this.data()?.applications ?? []) if (statuses.includes(item.status)) count++; return count;
  }

  // 汇总本人报销状态。
  // Count the current employee's claims by status.
  claimCount(status: string): number {
    let count = 0; for (const claim of this.data()?.claims ?? []) if (claim.status === status) count++; return count;
  }

  // 仅累计本年已支付报销，不包含待审批或已批准但未支付的金额。
  // Sum only claims actually reimbursed this year, excluding pending or unpaid approvals.
  get reimbursedThisYear(): number {
    let cents = 0;
    for (const claim of this.data()?.claims ?? []) {
      if (claim.status === 'REIMBURSED' && claim.reimbursedAt?.startsWith(String(this.year) + '-')) cents += Math.round(claim.amount * 100);
    }
    return cents / 100;
  }
}
