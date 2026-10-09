import { IconComponent } from '../../../components/icon/icon.component';
import { ListSort } from '../../../components/sorting/list-sort';
import { SortHeaderComponent } from '../../../components/sorting/sort-header.component';
import { ADMIN_LIST_PAGE_SIZE } from '../../../components/pagination/pagination.config';
import { RetryButtonComponent } from '../../../components/retry-button/retry-button.component';
import { Component, DestroyRef, inject, signal } from '@angular/core';
import { CurrencyPipe, DatePipe, DecimalPipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subscription } from 'rxjs';
import { PaginationComponent } from '../../../components/pagination/pagination.component';
import { AdminHomeService } from '../../../services/admin-home.service';
import type { AdminActivity, AdminHome } from '../../../models/admin-home.model';

@Component({
  selector: 'app-admin-home', standalone: true,
  imports: [IconComponent, SortHeaderComponent, RetryButtonComponent, RouterLink, CurrencyPipe, DatePipe, DecimalPipe, PaginationComponent],
  templateUrl: './admin-home.component.html', styleUrl: './admin-home.component.scss'
})
export class AdminHomeComponent {
  readonly activitySort = new ListSort('occurredAt', 'descending');

  readonly pageSize = ADMIN_LIST_PAGE_SIZE;
  private readonly service = inject(AdminHomeService);
  private readonly destroyRef = inject(DestroyRef);
  private request?: Subscription;
  readonly data = signal<AdminHome | null>(null);
  readonly loading = signal(true);
  readonly error = signal('');
  readonly activityPage = signal(1);

  // 页面创建后读取真实数据，不用示例数字冒充统计。
  // Load real data when the page is created without presenting sample numbers as statistics.
  constructor() { this.load(); }

  // 刷新时取消旧请求并重置页码，失败状态与真实空数据分开显示。
  // Cancel older requests and reset pagination on refresh, distinguishing errors from genuine empty data.
  load(): void {
    this.request?.unsubscribe(); this.loading.set(true); this.error.set(''); this.data.set(null); this.activityPage.set(1);
    const page = this;
    this.request = this.service.getHome().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: function (data) { page.data.set(data); page.loading.set(false); },
      error: function () { page.error.set('Unable to load Admin Home. Please try again.'); page.loading.set(false); }
    });
  }

  // 欢迎语使用真实账号姓名的第一个单词。
  // Use the first word of the actual account name in the greeting.
  get firstName(): string { return this.data()?.fullName.trim().split(/\s+/)[0] || 'Administrator'; }

  // 使用后端的新加坡日期确定显示年份，避免浏览器时区造成跨年偏差。
  // Derive the year from the server's Singapore date to avoid browser time-zone shifts.
  get year(): number { return Number(this.data()?.today.slice(0, 4)); }

  // 环形图仅比较已有余额和对应职位标准，显示值不被图形的范围限制改变。
  // Compare existing balances with designation standards; chart clamping never alters the displayed amounts.
  get percentage(): number {
    const budget = this.data()?.budget;
    if (!budget || budget.referenceEntitlement <= 0) return 0;
    return Math.max(0, Math.min(100, budget.remaining / budget.referenceEntitlement * 100));
  }

  // 没有标准额度时显示中性圆环，不暗示额度已经用完。
  // Show a neutral ring when no reference exists without suggesting an exhausted allowance.
  get ringBackground(): string { return 'conic-gradient(#d2942e ' + this.percentage + '%, #edf0f5 0)'; }

  // 提醒数量按存在的提醒种类计数，不把员工数和批次数相加。
  // Count alert categories rather than adding unrelated employee and batch counts.
  get alertCount(): number {
    const alerts = this.data()?.alerts; if (!alerts) return 0;
    let count = 0;
    if (alerts.missingReportingManager > 0) count++;
    if (alerts.missingBalance > 0) count++;
    if (alerts.nextYearHolidaysMissing) count++;
    if (alerts.batchesStartingSoon > 0) count++;
    return count;
  }

  // 最近动态每页十条，列表缩短时限制当前页。
  // Paginate recent activity in groups of ten and clamp the page when the list shrinks.
  get currentPage(): number { return Math.max(1, Math.min(this.activityPage(), Math.ceil((this.data()?.activities.length ?? 0) / this.pageSize) || 1)); }

  // 只显示当前页记录，列表不添加内部滚动条。
  // Show only the current page without an internal list scrollbar.
  get visibleActivity(): AdminActivity[] { const start = (this.currentPage - 1) * this.pageSize; return this.activitySort.apply(this.data()?.activities ?? [], this.activitySortValue.bind(this)).slice(start, start + this.pageSize); }

  // 按显示的类型名称排序，日期仍使用完整时间戳，排序后再分页。
  // Sort types by their displayed labels and dates by full timestamps before pagination.
  private activitySortValue(item: AdminActivity, key: string): string {
    return key === 'kind' ? this.activityLabel(item.kind) : item.occurredAt;
  }

  // 动态使用英文类别与颜色同时识别，不只依赖颜色。
  // Identify activity with English category labels as well as colour.
  activityLabel(kind: string): string {
    const labels: Record<string, string> = { APPLICATION: 'Application', CLAIM: 'Claim', BATCH: 'Batch', APPROVED: 'Approved', REJECTED: 'Rejected', COMPLETED: 'Completed', PAYMENT: 'Reimbursed' };
    return labels[kind] ?? 'Activity';
  }
}
