import { IconComponent } from '../../../components/icon/icon.component';
import { Component, DestroyRef, inject, signal } from '@angular/core';
import { CurrencyPipe, DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ManagerReportService, type ManagerReportData } from '../../../services/manager-report.service';
import { ListSort } from '../../../components/sorting/list-sort';
import { SortHeaderComponent } from '../../../components/sorting/sort-header.component';
import { PaginationComponent } from '../../../components/pagination/pagination.component';
import { LIST_PAGE_SIZE } from '../../../components/pagination/pagination.config';
import { RetryButtonComponent } from '../../../components/retry-button/retry-button.component';
import { EnglishDateInputComponent } from '../../../components/date-input/english-date-input.component';
import { adminError, csvCell, displayName, downloadFile } from '../../admin/shared/admin-format';

type ReportKind = 'attendance' | 'budget' | 'claims';
@Component({
  selector: 'app-manager-reports', standalone: true,
  imports: [IconComponent, CurrencyPipe, DatePipe, FormsModule, SortHeaderComponent, PaginationComponent, RetryButtonComponent, EnglishDateInputComponent],
  templateUrl: './manager-reports.component.html',
  styleUrls: ['../../admin/shared/admin-page.scss', './manager-reports.component.scss']
})
export class ManagerReportsComponent {
  private readonly service = inject(ManagerReportService);
  private readonly destroyRef = inject(DestroyRef);
  readonly data = signal<ManagerReportData | null>(null);
  readonly loading = signal(false);
  readonly error = signal('');
  readonly loadedAt = signal<Date | null>(null);
  readonly sort = new ListSort('startDate');
  readonly pageSize = LIST_PAGE_SIZE;
  readonly display = displayName;
  kind: ReportKind = 'attendance';
  employeeId = ''; search = ''; category = ''; status = ''; from = ''; to = ''; page = 1;

  // 进入报表时读取数据，不修改申请、报销或余额。
  // Read reports on entry without changing applications, claims or balances.
  constructor() { this.load(); }

  // 刷新时清除旧快照，任何接口失败都禁止导出不完整的报表。
  // Clear the old snapshot on refresh and block incomplete exports if any endpoint fails.
  load(): void {
    if (this.loading()) return;
    this.loading.set(true); this.error.set(''); this.data.set(null); this.loadedAt.set(null);
    const page = this;
    this.service.load().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: function (data) { page.data.set(data); page.loadedAt.set(new Date()); page.loading.set(false); },
      error: function (error: unknown) { page.error.set(error instanceof Error && !( 'status' in error) ? error.message : adminError(error)); page.loading.set(false); }
    });
  }

  // 切换报表保留员工选择，清除不适用的筛选条件和排序。
  // Preserve employee selection while clearing irrelevant filters and sorting between reports.
  select(kind: ReportKind): void {
    this.kind = kind; this.search = ''; this.category = ''; this.status = ''; this.from = ''; this.to = '';
    this.sort.setDefault(kind === 'attendance' ? 'startDate' : kind === 'budget' ? 'fullName' : 'submittedAt', kind === 'claims' ? 'descending' : 'ascending'); this.page = 1;
  }

  // 条件变化后返回第一页。
  // Return to page one after a filter changes.
  resetPage(): void { this.page = 1; }

  // 当前余额没有历史日期筛选；其他报表拒绝倒置的日期范围。
  // Current balances have no historical date filter; other reports reject inverted ranges.
  get invalidRange(): boolean { return this.kind !== 'budget' && !!this.from && !!this.to && this.from > this.to; }

  // 员工编号与名称均可搜索，员工下拉框只包含直属团队。
  // Search employee names and numbers, with selection restricted to direct reports.
  private matchesEmployee(id: number): boolean { return !this.employeeId || String(id) === this.employeeId; }

  // 按所选区间与课程日期是否重叠筛选，仅保留已批准及已完成申请。
  // Filter overlapping training dates and include only approved or completed applications.
  get attendance() {
    if (this.invalidRange) return [];
    const page = this;
    return this.sort.apply((this.data()?.applications ?? []).filter(function (row) {
      return (row.status === 'APPROVED' || row.status === 'COMPLETED') && page.matchesEmployee(row.employeeId)
        && (!page.category || row.categoryName === page.category) && (!page.status || row.status === page.status)
        && (!page.from || row.endDate >= page.from) && (!page.to || row.startDate <= page.to)
        && (row.employeeName + ' ' + row.employeeNumber + ' ' + row.courseName + ' ' + row.courseCode).toLowerCase().includes(page.search.trim().toLowerCase());
    }));
  }

  // 按当前报销状态分列汇总，拒绝及撤回记录不算待付或已付；用分求和避免浮点误差。
  // Aggregate current claim states separately; rejected/withdrawn claims are not payable; sum cents to avoid floating-point drift.
  get budgets() {
    const page = this;
    const totals = new Map<number, { pending: number; awaitingPayment: number; reimbursed: number }>();
    for (const claim of this.data()?.claims ?? []) {
      const id = claim.application.employeeId;
      const amounts = totals.get(id) ?? { pending: 0, awaitingPayment: 0, reimbursed: 0 };
      const cents = Math.round(claim.claimAmount * 100);
      if (claim.status === 'SUBMITTED') amounts.pending += cents;
      if (claim.status === 'APPROVED') amounts.awaitingPayment += cents;
      if (claim.status === 'REIMBURSED') amounts.reimbursed += cents;
      totals.set(id, amounts);
    }
    return this.sort.apply((this.data()?.team.members ?? []).filter(function (member) {
      return page.matchesEmployee(member.employeeId) && (member.fullName + ' ' + member.employeeNumber).toLowerCase().includes(page.search.trim().toLowerCase());
    }).map(function (member) {
      const amounts = totals.get(member.employeeId) ?? { pending: 0, awaitingPayment: 0, reimbursed: 0 };
      return { ...member, pending: amounts.pending / 100, awaitingPayment: amounts.awaitingPayment / 100, reimbursed: amounts.reimbursed / 100 };
    }));
  }

  // 与 Admin 一致按报销提交日期筛选，保留全部状态供查看与导出。
  // Match Admin's submission-date filtering and retain every claim status for review/export.
  get claims() {
    if (this.invalidRange) return [];
    const page = this;
    return this.sort.apply((this.data()?.claims ?? []).filter(function (row) {
      const date = row.submittedAt.slice(0, 10); const application = row.application;
      return page.matchesEmployee(application.employeeId) && (!page.status || row.status === page.status)
        && (!page.from || date >= page.from) && (!page.to || date <= page.to)
        && (application.employeeName + ' ' + application.employeeNumber + ' ' + application.courseName + ' ' + application.courseCode + ' ' + row.claimNumber).toLowerCase().includes(page.search.trim().toLowerCase());
    }));
  }

  // 每种报表共用固定页大小，先筛选排序再分页。
  // Filter and sort before paging, using the same fixed page size for every report.
  get total(): number { return this.kind === 'attendance' ? this.attendance.length : this.kind === 'budget' ? this.budgets.length : this.claims.length; }
  // 刷新后限制页码，防止显示不存在的页。
  // Clamp the page after refreshing to avoid nonexistent pages.
  get currentPage(): number { return Math.max(1, Math.min(this.page, Math.ceil(this.total / this.pageSize) || 1)); }
  // 取得当前页的课程记录。
  // Read the current page of course records.
  get visibleAttendance() { return this.attendance.slice((this.currentPage - 1) * this.pageSize, this.currentPage * this.pageSize); }
  // 取得当前页的余额汇总。
  // Read the current page of balance summaries.
  get visibleBudgets() { return this.budgets.slice((this.currentPage - 1) * this.pageSize, this.currentPage * this.pageSize); }
  // 取得当前页的报销记录。
  // Read the current page of claims.
  get visibleClaims() { return this.claims.slice((this.currentPage - 1) * this.pageSize, this.currentPage * this.pageSize); }

  // 导出全部筛选结果而非仅当前页，沿用 Admin 的引号及公式转义。
  // Export all filtered rows, not just the visible page, using Admin's quote/formula escaping.
  csv(): string {
    const rows: unknown[][] = [];
    if (this.kind === 'attendance') {
      rows.push(['Course ID', 'Application ID', 'Employee ID', 'Employee', 'Course', 'Category', 'From', 'To', 'Training days', 'Course fee (SGD)', 'Status']);
      for (const row of this.attendance) rows.push([row.courseCode, row.applicationNumber, row.employeeNumber, row.employeeName, row.courseName, displayName(row.categoryName), row.startDate, row.endDate, row.trainingDays, row.courseFee.toFixed(2), displayName(row.status)]);
    } else if (this.kind === 'budget') {
      rows.push(['Employee ID', 'Employee', 'Current remaining budget (SGD)', 'Current remaining days', 'Pending approval (SGD)', 'Awaiting payment (SGD)', 'Reimbursed to date (SGD)', 'Snapshot time']);
      for (const row of this.budgets) rows.push([row.employeeNumber, row.fullName, row.remainingBudget === null ? 'Not allocated' : row.remainingBudget.toFixed(2), row.remainingDays ?? 'Not allocated', row.pending.toFixed(2), row.awaitingPayment.toFixed(2), row.reimbursed.toFixed(2), this.loadedAt()?.toISOString()]);
    } else {
      rows.push(['Course ID', 'Claim ID', 'Application ID', 'Employee ID', 'Employee', 'Course', 'Claim amount (SGD)', 'Status', 'Submitted at', 'Reviewed at', 'Reimbursed at']);
      for (const row of this.claims) rows.push([row.application.courseCode, row.claimNumber, row.applicationNumber, row.application.employeeNumber, row.application.employeeName, row.application.courseName, row.claimAmount.toFixed(2), displayName(row.status), row.submittedAt, row.reviewedAt, row.reimbursedAt]);
    }
    return '\uFEFF' + rows.map(function (row) { return row.map(csvCell).join(','); }).join('\r\n');
  }

  // 无数据、加载失败或日期无效时不可导出，不发送数据到外部服务。
  // Block empty, failed or invalid exports and never send data to an external service.
  export(): void {
    if (this.loading() || this.error() || this.invalidRange || !this.total) return;
    downloadFile(new Blob([this.csv()], { type: 'text/csv;charset=utf-8;' }), 'team-' + this.kind + '.csv');
  }
}
