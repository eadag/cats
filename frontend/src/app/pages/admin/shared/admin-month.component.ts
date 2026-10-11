import { CalendarDayDialogComponent } from '../../../components/calendar-day-dialog/calendar-day-dialog.component';
import { IconComponent } from '../../../components/icon/icon.component';
import { ListSort } from '../../../components/sorting/list-sort';
import { SortHeaderComponent } from '../../../components/sorting/sort-header.component';
import { SortControlComponent } from '../../../components/sorting/sort-control.component';
import { ADMIN_LIST_PAGE_SIZE } from '../../../components/pagination/pagination.config';
import { EnglishDateInputComponent } from '../../../components/date-input/english-date-input.component';
import { Component, Input, OnChanges } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { PaginationComponent } from '../../../components/pagination/pagination.component';
import type { AdminCalendarEvent } from '../../../models/admin-management.model';

@Component({
  selector: 'app-admin-month',
  standalone: true,
  imports: [CalendarDayDialogComponent, IconComponent, SortHeaderComponent, SortControlComponent, EnglishDateInputComponent, CommonModule, FormsModule, PaginationComponent],
  templateUrl: './admin-month.component.html',
  styleUrl: './admin-month.component.scss',
})
export class AdminMonthComponent implements OnChanges {
  readonly listSort = new ListSort('start');
  readonly daySort = new ListSort('start');

  readonly pageSize = ADMIN_LIST_PAGE_SIZE;
  @Input() events: AdminCalendarEvent[] = [];
  @Input() holidays: AdminCalendarEvent[] = [];
  // 培训日历可隐藏假期图例，公共假期页面仍保留该图例。
  // Let the training calendar hide the holiday legend while retaining it on the public holidays page.
  @Input() showHolidayLegend = true;
  // 列表无需颜色图例时隐藏它，月视图仍保留颜色说明。
  // Hide the optional list legend while retaining the month-view colour key.
  @Input() showListLegend = true;
  // 假期页面已有表格入口，日历可关闭重复的 Month/List 切换。
  // Disable the duplicate Month/List switch when the holiday page already has a table view.
  @Input() allowListView = true;
  readonly today = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Singapore',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
  month = this.today.slice(0, 7);
  list = false;
  page = 1;
  selectedDate = '';
  dayPage = 1;
  readonly weekdays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  // 筛选减少记录后收紧页码，保留仍有效的当前页。
  // Clamp pages when filtered records shrink, preserving a still-valid current page.
  ngOnChanges(): void {
    this.page = Math.max(1, Math.min(this.page, Math.ceil(this.monthEvents.length / this.pageSize)));
    this.dayPage = Math.max(
      1,
      Math.min(this.dayPage, Math.ceil(this.eventsOn(this.selectedDate).length / this.pageSize)),
    );
  }
  // 月份变化后重置分页及所选日期。
  // Reset pagination and date selection after changing months.
  changed(): void {
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(this.month) || Number(this.month.slice(0, 4)) < 1)
      this.month = this.today.slice(0, 7);
    this.page = 1;
    this.selectedDate = '';
    this.dayPage = 1;
  }
  // 按日历月份导航，避免时区造成日期偏移。
  // Navigate calendar months without time-zone date shifts.
  move(offset: number): void {
    const date = new Date(this.month + '-01T00:00:00Z');
    date.setUTCMonth(date.getUTCMonth() + offset);
    this.month = date.toISOString().slice(0, 7);
    this.changed();
  }
  // 返回新加坡当前月份。
  // Return to the current Singapore month.
  goToday(): void {
    this.month = this.today.slice(0, 7);
    this.changed();
  }
  // 创建从周一开始的完整月份网格。
  // Build complete calendar weeks starting on Monday.
  get days(): { date: string; number: number; inMonth: boolean; weekend: boolean }[] {
    const first = new Date(this.month + '-01T00:00:00Z');
    const offset = (first.getUTCDay() + 6) % 7;
    const end = new Date(first);
    end.setUTCMonth(end.getUTCMonth() + 1);
    end.setUTCDate(0);
    const count = Math.ceil((offset + end.getUTCDate()) / 7) * 7;
    first.setUTCDate(first.getUTCDate() - offset);
    const result = [];
    for (let i = 0; i < count; i++) {
      const date = first.toISOString().slice(0, 10);
      result.push({
        date,
        number: first.getUTCDate(),
        inMonth: date.startsWith(this.month),
        weekend: first.getUTCDay() === 0 || first.getUTCDay() === 6,
      });
      first.setUTCDate(first.getUTCDate() + 1);
    }
    return result;
  }
  // 培训排除周末和假期；假期本身仍完整展示。
  // Exclude weekends and holidays from training while displaying holidays in full.
  eventsOn(date: string): AdminCalendarEvent[] {
    const weekday = new Date(date + 'T00:00:00Z').getUTCDay();
    let holiday = false;
    for (const item of [...this.holidays, ...this.events])
      if (item.kind === 'HOLIDAY' && item.start <= date && item.end >= date) holiday = true;
    const result: AdminCalendarEvent[] = [];
    for (const item of this.events)
      if (
        item.start <= date &&
        item.end >= date &&
        !(item.workingOnly && (weekday === 0 || weekday === 6 || holiday))
      )
        result.push(item);
    return result;
  }
  // 月列表包含跨月但与本月重叠的记录。
  // Include records that overlap the month even when they start in another month.
  get monthEvents(): AdminCalendarEvent[] {
    const last = new Date(this.month + '-01T00:00:00Z');
    last.setUTCMonth(last.getUTCMonth() + 1);
    last.setUTCDate(0);
    const result: AdminCalendarEvent[] = [];
    for (const item of this.events)
      if (item.start <= last.toISOString().slice(0, 10) && item.end >= this.month + '-01')
        result.push(item);
    return result.sort(function (a, b) {
      return a.start.localeCompare(b.start) || a.title.localeCompare(b.title);
    });
  }
  // 月列表使用五条一页。
  // Paginate the month list five records at a time.
  get listRows(): AdminCalendarEvent[] {
    return this.listSort.apply(this.monthEvents).slice((this.page - 1) * this.pageSize, this.page * this.pageSize);
  }
  // 点击日期打开独立分页明细，避免把多个事件挤在格子里。
  // Open paginated day details instead of crowding many events into one cell.
  select(date: string): void {
    if (!this.eventsOn(date).length) return;
    this.selectedDate = date;
    this.dayPage = 1;
  }
  // 当日详情使用五条一页。
  // Paginate selected-day details five events at a time.
  get dayRows(): AdminCalendarEvent[] {
    return this.daySort.apply(this.eventsOn(this.selectedDate)).slice((this.dayPage - 1) * this.pageSize, this.dayPage * this.pageSize);
  }
}
