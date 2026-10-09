import { ValidateFormDirective, ValidationFieldDirective } from '../../../directives/validate-form.directive';
import { IconComponent } from '../../../components/icon/icon.component';
import { ListSort } from '../../../components/sorting/list-sort';
import { SortHeaderComponent } from '../../../components/sorting/sort-header.component';
import { LIST_PAGE_SIZE } from '../../../components/pagination/pagination.config';
import { RetryButtonComponent } from '../../../components/retry-button/retry-button.component';
import { Component, DestroyRef, ElementRef, ViewChild, WritableSignal, inject, signal } from '@angular/core';
import { CurrencyPipe, DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { PaginationComponent } from '../../../components/pagination/pagination.component';
import { ApplicationApprovalService } from '../../../services/application-approval.service';
import type { TeamApplication } from '../../../models/team-application.model';

type Section = 'pending' | 'history';

// 员工行仅保存身份和当前余额，多个申请不能重复累加同一员工的余额。
// Employee rows hold identity and current allowance; never sum balances repeated across applications.
type PendingEmployee = Pick<TeamApplication, 'employeeId' | 'employeeNumber' | 'employeeName' | 'remainingBudget' | 'remainingDays'>;

@Component({
  selector: 'app-application-approvals', standalone: true,
  imports: [ValidateFormDirective, ValidationFieldDirective, IconComponent, SortHeaderComponent, RetryButtonComponent, CurrencyPipe, DatePipe, FormsModule, PaginationComponent],
  templateUrl: './application-approvals.component.html', styleUrl: './application-approvals.component.scss'
})
export class ApplicationApprovalsComponent {
  readonly sorts = { pending: new ListSort('submittedAt'), history: new ListSort('reviewedAt', 'descending') };

  readonly groupByEmployee = signal(false);
  readonly expandedEmployeeIds = signal<ReadonlySet<number>>(new Set());
  readonly employeePage = signal(1);
  readonly employeeSort = new ListSort('employeeId');
  private readonly employeeApplicationStates = new Map<number, { page: WritableSignal<number>; sort: ListSort }>();

  private readonly service = inject(ApplicationApprovalService);
  private readonly destroyRef = inject(DestroyRef);
  @ViewChild('details') private details?: ElementRef<HTMLDialogElement>;
  readonly records = signal<TeamApplication[]>([]);
  readonly loading = signal(false);
  readonly error = signal('');
  readonly success = signal('');
  readonly selected = signal<TeamApplication | null>(null);
  readonly busy = signal(false);
  readonly actionError = signal('');
  readonly needsReload = signal(false);
  readonly submitting = signal<'approve' | 'reject' | null>(null);
  readonly pageSize = LIST_PAGE_SIZE;
  readonly pages = { pending: signal(1), history: signal(1) };
  readonly search = { pending: signal(''), history: signal('') };
  readonly decisionFilter = signal('');
  readonly sections: { id: Section; title: string; description: string }[] = [
    { id: 'pending', title: 'Pending Applications', description: 'Review course applications from your direct reports.' },
    { id: 'history', title: 'Approval History', description: 'Review decisions for your direct reports. Completed and cancelled courses retain their original decision.' }
  ];
  comment = '';

  // 进入页面即读取真实团队记录，不生成示例申请。
  // Load real team records on entry without generating sample applications.
  constructor() { this.load(); }

  // 查询失败保留两个列表结构，但隐藏过期记录并提供重试。
  // Retain both list sections after failure while hiding stale rows and offering retry.
  load(): void {
    if (this.loading() || this.busy()) return;
    this.loading.set(true); this.error.set(''); this.records.set([]);
    const page = this;
    this.service.getRecords().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: function (records) {
        for (const record of records) page.employeeApplicationState(record.employeeId);
        page.records.set(records); page.loading.set(false);
        // 刷新后只移除已没有待审批记录的分组，保留其他员工的展开状态。
        // Remove only groups with no pending requests after refresh, retaining other expanded employees.
        const expanded = new Set<number>();
        for (const employeeId of page.expandedEmployeeIds()) {
          if (page.pendingForEmployee(employeeId).length > 0) expanded.add(employeeId);
        }
        page.expandedEmployeeIds.set(expanded); },
      error: function (error: HttpErrorResponse) {
        page.error.set(error.status === 403 ? 'You do not have permission to view team approvals.' : 'Unable to load team applications. Please try again.');
        page.loading.set(false);
      }
    });
  }

  // 待审批只包括 APPLIED 和 UPDATED；是否已经开课由后端另行判断。
  // Pending includes only APPLIED and UPDATED; the backend separately determines whether the course has started.
  isPending(item: TeamApplication): boolean { return item.status === 'APPLIED' || item.status === 'UPDATED'; }

  // 历史只包含有真实审批决定的记录；未审批即撤回的申请不视为审批历史。
  // History contains genuine review decisions; withdrawals before review are not approval history.
  filtered(section: Section): TeamApplication[] {
    const keyword = this.search[section]().trim().toLowerCase(); const result: TeamApplication[] = [];
    for (const item of this.records()) {
      if (section === 'pending' ? !this.isPending(item) : !item.decision) continue;
      if (!item.employeeName.toLowerCase().includes(keyword) && !(item.courseCode + " " + item.applicationNumber + " " + item.employeeNumber + " " + item.courseName).toLowerCase().includes(keyword)) continue;
      if (section === 'history' && this.decisionFilter() && item.decision !== this.decisionFilter()) continue;
      result.push(item);
    }
    result.sort(function (a, b) {
      if (section === 'pending') return a.submittedAt.localeCompare(b.submittedAt) || a.applicationId - b.applicationId;
      return (b.reviewedAt ?? '').localeCompare(a.reviewedAt ?? '') || b.applicationId - a.applicationId;
    });
    return this.sorts[section].apply(result);
  }

  // 筛选或审批后列表变短时限制页码，避免空白的越界页。
  // Clamp page numbers after filtering or review so shrinking lists do not leave out-of-range pages.
  currentPage(section: Section): number { return Math.max(1, Math.min(this.pages[section](), Math.ceil(this.filtered(section).length / this.pageSize) || 1)); }

  // 两块列表分别以五条为一页，不使用内部列表滚动。
  // Page each list independently with five records per page and no internal list scrolling.
  visible(section: Section): TeamApplication[] {
    const start = (this.currentPage(section) - 1) * this.pageSize; return this.filtered(section).slice(start, start + this.pageSize);
  }

  // 用户更改搜索或筛选时只重置所属列表。
  // Reset only the relevant list when its search or filter changes.
  resetPage(section: Section): void {
    this.pages[section].set(1);
    if (section === 'pending') this.resetEmployeePage();
  }

  // 再次点击恢复普通列表，保留原列表的搜索、排序和页码。
  // Toggle back to the flat list while preserving its search, ordering and page.
  toggleGrouping(): void {
    if (this.loading() || this.busy()) return;
    this.groupByEmployee.set(!this.groupByEmployee());
    this.expandedEmployeeIds.set(new Set());
    this.resetEmployeePage();
  }

  // 使用员工 ID 去重；搜索先找到员工，展开后仍可查看该员工全部待审批申请。
  // Deduplicate by employee ID; search identifies employees, then expansion shows all their pending requests.
  get employeeGroups(): PendingEmployee[] {
    const employees = new Map<number, PendingEmployee>();
    for (const item of this.filtered('pending')) {
      if (!employees.has(item.employeeId)) employees.set(item.employeeId, {
        employeeId: item.employeeId, employeeNumber: item.employeeNumber, employeeName: item.employeeName,
        remainingBudget: item.remainingBudget, remainingDays: item.remainingDays
      });
    }
    return this.employeeSort.apply(Array.from(employees.values()));
  }

  // 按员工数量分页，审批后员工行减少时自动限制页码。
  // Page by employee count and clamp the page when reviews remove employee rows.
  get currentEmployeePage(): number {
    return Math.max(1, Math.min(this.employeePage(), Math.ceil(this.employeeGroups.length / this.pageSize) || 1));
  }

  // 外层每页最多五个员工，避免一次渲染整个团队。
  // Show up to five employees per outer page instead of rendering the entire team.
  get visibleEmployees(): PendingEmployee[] {
    const start = (this.currentEmployeePage - 1) * this.pageSize;
    return this.employeeGroups.slice(start, start + this.pageSize);
  }

  // 员工排序或搜索变化时返回第一页，保留各员工独立的展开和分页状态。
  // Return to page one after sorting or search while preserving each employee's expansion and paging.
  resetEmployeePage(): void { this.changeEmployeePage(1); }

  // 外层翻页不关闭其他员工，返回该页时可以继续查看已展开的申请。
  // Keep employee groups open across outer pagination so returning to a page restores their details.
  changeEmployeePage(page: number): void { this.employeePage.set(page); }

  // 每个员工独立展开或收起，不影响其他已经打开的分组。
  // Expand or collapse each employee independently without closing other open groups.
  toggleEmployee(employeeId: number): void {
    this.employeeApplicationState(employeeId);
    const expanded = new Set(this.expandedEmployeeIds());
    if (expanded.has(employeeId)) expanded.delete(employeeId);
    else expanded.add(employeeId);
    this.expandedEmployeeIds.set(expanded);
  }

  // 为每位员工独立保存申请页码和排序，避免多个展开表格互相影响。
  // Store application paging and sorting per employee so multiple expanded tables stay independent.
  employeeApplicationState(employeeId: number): { page: WritableSignal<number>; sort: ListSort } {
    let state = this.employeeApplicationStates.get(employeeId);
    if (!state) {
      state = { page: signal(1), sort: new ListSort('applicationId') };
      this.employeeApplicationStates.set(employeeId, state);
    }
    return state;
  }

  // 内层严格按员工 ID 和待审批状态过滤，不混入其他员工或审批历史。
  // Filter the inner list by employee ID and pending state, excluding other employees and review history.
  pendingForEmployee(employeeId: number): TeamApplication[] {
    const rows: TeamApplication[] = [];
    for (const item of this.records()) if (item.employeeId === employeeId && this.isPending(item)) rows.push(item);
    return this.employeeApplicationState(employeeId).sort.apply(rows);
  }

  // 审批后申请数量变少时，内层页码同样不能越界。
  // Clamp the inner page after reviews reduce the employee's pending count.
  currentEmployeeApplicationPage(employeeId: number): number {
    return Math.max(1, Math.min(this.employeeApplicationState(employeeId).page(), Math.ceil(this.pendingForEmployee(employeeId).length / this.pageSize) || 1));
  }

  // 内层申请也使用固定五条分页，点击课程继续打开原审批窗口。
  // Page inner applications in groups of five and reuse the existing review dialog from course links.
  visibleEmployeeApplications(employeeId: number): TeamApplication[] {
    const start = (this.currentEmployeeApplicationPage(employeeId) - 1) * this.pageSize;
    return this.pendingForEmployee(employeeId).slice(start, start + this.pageSize);
  }

  // 固定枚举转为英文可读名称，不更改服务端保存的值。
  // Format fixed enums into readable English without changing their stored values.
  label(value: string): string {
    if (value === 'APPLIED' || value === 'UPDATED') return 'Pending';
    if (value === 'DELETED') return 'Withdrawn';
    return value.replaceAll('_', ' ').toLowerCase().replace(/(^| )\w/g, function (letter) { return letter.toUpperCase(); });
  }

  // Review 打开审批表单；Details 打开只读历史，并清理上次输入。
  // Review opens the review form; Details opens read-only history and clears the previous input.
  open(item: TeamApplication): void {
    if (this.loading() || this.busy() || this.error()) return;
    this.selected.set(item); this.comment = ''; this.actionError.set(''); this.needsReload.set(false); this.success.set('');
    this.details?.nativeElement.showModal();
  }

  // 意见对批准和拒绝均必填；携带旧版本提交，避免覆盖员工最新修改。
  // Require a comment for approval and rejection and submit the displayed version to protect newer employee edits.
  review(decision: 'approve' | 'reject'): void {
    const item = this.selected();
    if (!item || !this.isPending(item) || this.busy() || this.needsReload() || this.loading()) return;
    if (decision === 'approve' && !item.canApprove) return;
    const comment = this.comment.trim();
    if (!comment || comment.length > 255) { this.actionError.set('Enter a review comment (1–255 characters).'); return; }
    this.busy.set(true); this.submitting.set(decision); this.actionError.set(''); const page = this;
    this.service.review(item.applicationId, decision, comment, item.version).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: function () {
        page.busy.set(false); page.submitting.set(null); page.close();
        page.success.set(decision === 'approve' ? 'Application approved.' : 'Application rejected. Reserved budget and training days have been returned.');
        page.load();
      },
      error: function (error: HttpErrorResponse) { page.handleError(error); }
    });
  }

  // 冲突或不确定的网络结果必须重新读取后才能再审批，禁止自动重试写入。
  // Require a reload after conflicts or uncertain network outcomes and never automatically retry a mutation.
  private handleError(error: HttpErrorResponse): void {
    this.busy.set(false); this.submitting.set(null);
    this.needsReload.set(error.status !== 400);
    if (error.status === 409) this.actionError.set('This application has changed. Reload the latest record before reviewing it again.');
    else if (error.status === 0 || error.status >= 500) this.actionError.set('The result could not be confirmed. Reload the latest record before trying again.');
    else if (error.status === 403) this.actionError.set('You are no longer allowed to review this application. Reload the list.');
    else if (error.status === 404) this.actionError.set('This application is no longer available. Reload the list.');
    else if (error.status === 400) this.actionError.set(typeof error.error?.message === 'string' ? error.error.message : 'The application could not be reviewed. Check your comment or reload the list.');
    else this.actionError.set('The review could not be completed. Reload the list before trying again.');
  }

  // 放弃过期窗口，重新读取列表；经理必须重新打开并确认最新内容。
  // Discard the stale dialog and reload; the manager must reopen and inspect the latest content.
  reloadLatest(): void { if (!this.busy()) { this.needsReload.set(false); this.close(); this.load(); } }

  // 原生 Escape 与关闭按钮走同一流程，提交过程中不能关闭。
  // Route native Escape and the close button through the same flow, preventing dismissal during submission.
  onCancel(event: Event): void { event.preventDefault(); this.close(); }

  // 关闭后清理选中记录；存在冲突时同时刷新列表，避免重开旧版本。
  // Clear the selected record on close and refresh conflicted lists to avoid reopening a stale version.
  close(): void {
    if (this.busy()) return;
    const refresh = this.needsReload(); this.needsReload.set(false);
    this.details?.nativeElement.close(); this.selected.set(null); this.comment = ''; this.actionError.set('');
    if (refresh) this.load();
  }
}
