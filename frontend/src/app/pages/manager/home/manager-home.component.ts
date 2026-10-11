import { CalendarDayDialogComponent } from '../../../components/calendar-day-dialog/calendar-day-dialog.component';
import { IconComponent } from '../../../components/icon/icon.component';
import { ListSort } from '../../../components/sorting/list-sort';
import { SortHeaderComponent } from '../../../components/sorting/sort-header.component';
import { SortControlComponent } from '../../../components/sorting/sort-control.component';
import { LIST_PAGE_SIZE } from '../../../components/pagination/pagination.config';
import { RetryButtonComponent } from '../../../components/retry-button/retry-button.component';
import { Component, DestroyRef, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subscription } from 'rxjs';
import { PaginationComponent } from '../../../components/pagination/pagination.component';
import { ManagerDashboardService } from '../../../services/manager-dashboard.service';
import type { ManagerDashboard, TeamTraining } from '../../../models/manager-dashboard.model';
import type { HomeHoliday, CalendarDay, CalendarEvent } from '../../../models/staff-dashboard.model';

@Component({
  selector: 'app-manager-home', standalone: true,
  imports: [CalendarDayDialogComponent, IconComponent, SortHeaderComponent, SortControlComponent, RetryButtonComponent, DatePipe, RouterLink, PaginationComponent],
  templateUrl: './manager-home.component.html', styleUrl: './manager-home.component.scss'
})
export class ManagerHomeComponent {
  readonly upcomingSort = new ListSort('startDate');
  readonly daySort = new ListSort('name');

  readonly pageSize = LIST_PAGE_SIZE;
  private readonly service = inject(ManagerDashboardService);
  private readonly destroyRef = inject(DestroyRef);
  private dashboardRequest?: Subscription;
  private holidayRequest?: Subscription;
  readonly today = this.singaporeToday();
  readonly month = signal(this.today.slice(0, 7) + '-01');
  readonly data = signal<ManagerDashboard | null>(null);
  readonly holidays = signal<HomeHoliday[]>([]);
  readonly loading = signal(true);
  readonly holidayLoading = signal(true);
  readonly error = signal('');
  readonly holidayError = signal('');
  readonly upcomingPage = signal(1);
  readonly selectedDay = signal<string | null>(null);
  readonly dayPage = signal(1);
  readonly weekdays = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'];

  // 首页独立加载团队数据与假期，任一失败均可重试。
  // Load team data and holidays independently and allow either request to be retried.
  constructor() { this.loadDashboard(); this.loadHolidays(); }

  // 使用新加坡日期作为今日和近期课程窗口的起点。
  // Use Singapore's date for Today and the upcoming-training window.
  private singaporeToday(): string {
    const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Singapore', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date());
    const values: Record<string, string> = {};
    for (const part of parts) values[part.type] = part.value;
    return values['year'] + '-' + values['month'] + '-' + values['day'];
  }

  // 无时区日期按本地中午处理，仅用于日期运算。
  // Treat date-only values as local noon for calendar arithmetic.
  private date(value: string): Date { return new Date(value + 'T12:00:00'); }

  // 输出不受 UTC 转换影响的年月日字符串。
  // Format a date without shifting its calendar day through UTC conversion.
  private key(value: Date): string {
    return value.getFullYear() + '-' + String(value.getMonth() + 1).padStart(2, '0') + '-' + String(value.getDate()).padStart(2, '0');
  }

  // 加载失败清除旧数据，避免把错误误显示为真实的零记录。
  // Clear stale data on reload and distinguish a failed request from a genuine empty result.
  loadDashboard(): void {
    this.dashboardRequest?.unsubscribe(); this.loading.set(true); this.error.set(''); this.data.set(null);
    this.selectedDay.set(null); this.upcomingPage.set(1);
    const page = this;
    this.dashboardRequest = this.service.getDashboard().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: function (data) { page.data.set(data); page.loading.set(false); },
      error: function () { page.error.set('Unable to load your team dashboard. Please try again.'); page.loading.set(false); }
    });
  }

  // 月历以周一开头，并补齐首尾所在周。
  // Start the calendar on Monday and include complete first and last weeks.
  get visibleDates(): Date[] {
    const first = this.date(this.month());
    const last = new Date(first.getFullYear(), first.getMonth() + 1, 0, 12);
    const offset = (first.getDay() + 6) % 7;
    const start = new Date(first); start.setDate(1 - offset);
    const result: Date[] = [];
    for (let i = 0; i < Math.ceil((offset + last.getDate()) / 7) * 7; i++) {
      const day = new Date(start); day.setDate(start.getDate() + i); result.push(day);
    }
    return result;
  }

  // 换月时取消旧请求，假期未确认前不显示可能错误的培训日期。
  // Cancel stale month requests and withhold training dates until holidays have been confirmed.
  loadHolidays(): void {
    this.holidayRequest?.unsubscribe(); this.holidays.set([]); this.holidayLoading.set(true); this.holidayError.set('');
    this.selectedDay.set(null); this.dayPage.set(1);
    const dates = this.visibleDates; const page = this;
    this.holidayRequest = this.service.getHolidays(this.key(dates[0]), this.key(dates[dates.length - 1]))
      .pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: function (items) { page.holidays.set(items); page.holidayLoading.set(false); },
        error: function () { page.holidayError.set('Unable to load public holidays. Calendar events are temporarily unavailable.'); page.holidayLoading.set(false); }
      });
  }

  // 翻月仅更新日历，不改变近期培训列表的日期范围或页码。
  // Change the calendar month without changing the upcoming list's date window or page.
  changeMonth(offset: number): void {
    const next = this.date(this.month()); next.setMonth(next.getMonth() + offset);
    this.month.set(this.key(next)); this.loadHolidays();
  }

  // 返回今天所在的月份。
  // Return to the month containing today.
  goToToday(): void { this.month.set(this.today.slice(0, 7) + '-01'); this.loadHolidays(); }

  // 两种待审批状态合并统计，已批准申请不计入。
  // Count both pending states while excluding approved applications.
  get pendingApplications(): number {
    let count = 0;
    for (const item of this.data()?.applications ?? []) if (item.status === 'APPLIED' || item.status === 'UPDATED') count++;
    return count;
  }

  // 近期培训仅包含从今天起三十个自然日内开始的已批准申请，每名员工分别计数。
  // Include approved applications starting in the thirty calendar days from today, counting each employee separately.
  get upcomingTraining(): TeamTraining[] {
    const end = this.date(this.today); end.setDate(end.getDate() + 30);
    const endKey = this.key(end); const result: TeamTraining[] = [];
    for (const item of this.data()?.applications ?? []) {
      if (item.status === 'APPROVED' && item.startDate >= this.today && item.startDate < endKey) result.push(item);
    }
    return result.sort(function (a, b) {
      return a.startDate.localeCompare(b.startDate) || a.startTime.localeCompare(b.startTime)
        || a.employeeName.localeCompare(b.employeeName) || a.applicationId - b.applicationId;
    });
  }

  // 近期培训每页五条，列表缩短时自动限制页码。
  // Show five upcoming records per page and clamp the page when the list shrinks.
  get currentUpcomingPage(): number { return Math.max(1, Math.min(this.upcomingPage(), Math.ceil(this.upcomingTraining.length / this.pageSize) || 1)); }

  // 只提取当前页数据，避免列表出现内部滚动条。
  // Extract the current page instead of adding an internal list scrollbar.
  get visibleUpcoming(): TeamTraining[] { const start = (this.currentUpcomingPage - 1) * this.pageSize; return this.upcomingSort.apply(this.upcomingTraining).slice(start, start + this.pageSize); }

  // 将待审批状态统一显示为 Pending。
  // Display both pending states as Pending.
  statusLabel(status: string): string { return status === 'APPROVED' ? 'Approved' : 'Pending'; }

  // 假期显示完整跨度，课程排除周末与假期；撤回、拒绝和取消记录不占用日程。
  // Show full holiday spans and omit training on weekends/holidays or for withdrawn, rejected and cancelled records.
  get calendarDays(): CalendarDay[] {
    const result: CalendarDay[] = [];
    for (const date of this.visibleDates) {
      const key = this.key(date); const weekend = date.getDay() === 0 || date.getDay() === 6;
      const events: CalendarEvent[] = [];
      if (!this.holidayLoading() && !this.holidayError()) {
        for (const holiday of this.holidays()) {
          const end = this.date(holiday.holidayStartDate); end.setDate(end.getDate() + holiday.holidayDuration - 1);
          if (key >= holiday.holidayStartDate && key <= this.key(end)) events.push({ key: 'holiday-' + holiday.holidayId,
            name: holiday.holidayName, label: 'Public holiday', kind: 'holiday', detail: holiday.holidayName + ' · Public holiday' });
        }
        if (!weekend && events.length === 0 && !this.loading() && !this.error()) {
          for (const item of this.data()?.applications ?? []) {
            if (['APPLIED', 'UPDATED', 'APPROVED'].includes(item.status) && key >= item.startDate && key <= item.endDate) {
              const label = this.statusLabel(item.status);
              events.push({ key: 'application-' + item.applicationId, name: item.employeeName + ' · ' + item.courseName,
                label, kind: label.toLowerCase(), detail: item.courseCode + ' · ' + item.applicationNumber + ' · ' + item.employeeName + ' · ' + item.courseName + ' · ' + label
                + ' · ' + item.startDate + ' to ' + item.endDate + ' · Starts ' + item.startTime.slice(0, 5)
                + (item.duration % 1 !== 0 && key === item.endDate ? ' · Half day' : '') });
            }
          }
        }
      }
      result.push({ key, day: date.getDate(), inMonth: key.slice(0, 7) === this.month().slice(0, 7), weekend, today: key === this.today, events });
    }
    return result;
  }

  // 有事件的日期使用分页弹窗展示，不改变日历格子的高度。
  // Show populated dates in a paginated modal without growing calendar cells.
  selectDay(key: string): void {
    for (const day of this.calendarDays) {
      if (day.key === key && day.events.length) {
        this.selectedDay.set(key); this.dayPage.set(1); return;
      }
    }
  }

  // 从当前日历读取选中日期的全部事件。
  // Read every event for the selected date from the current calendar.
  get selectedEvents(): CalendarEvent[] {
    for (const day of this.calendarDays) if (day.key === this.selectedDay()) return day.events;
    return [];
  }

  // 展开日期的明细也采用每页五条的编号分页。
  // Use five-record numbered pages for expanded daily details as well.
  get visibleDayEvents(): CalendarEvent[] { const start = (this.dayPage() - 1) * this.pageSize; return this.daySort.apply(this.selectedEvents).slice(start, start + this.pageSize); }
}
