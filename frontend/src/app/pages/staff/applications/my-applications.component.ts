import { IconComponent } from '../../../components/icon/icon.component';
import { ListSort, SortValue, valueAt } from '../../../components/sorting/list-sort';
import { SortHeaderComponent } from '../../../components/sorting/sort-header.component';
import { LIST_PAGE_SIZE } from '../../../components/pagination/pagination.config';
import { RetryButtonComponent } from '../../../components/retry-button/retry-button.component';
import { Component, DestroyRef, ElementRef, ViewChild, inject, signal } from '@angular/core';
import { CurrencyPipe, DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { PaginationComponent } from '../../../components/pagination/pagination.component';
import { CourseApplicationService } from '../../../services/course-application.service';
import type { PersonalApplication } from '../../../models/personal-application.model';

type Section = 'applications' | 'history';

@Component({
  selector: 'app-my-applications', standalone: true,
  imports: [IconComponent, SortHeaderComponent, RetryButtonComponent, CurrencyPipe, DatePipe, FormsModule, PaginationComponent],
  templateUrl: './my-applications.component.html', styleUrl: './my-applications.component.scss'
})
export class MyApplicationsComponent {
  readonly sorts = { applications: new ListSort('submittedAt', 'descending'), history: new ListSort('completedAt', 'descending') };

  private readonly service = inject(CourseApplicationService);
  private readonly destroyRef = inject(DestroyRef);
  @ViewChild('details') private details?: ElementRef<HTMLDialogElement>;
  readonly records = signal<PersonalApplication[]>([]);
  readonly loading = signal(false);
  readonly error = signal('');
  readonly selected = signal<PersonalApplication | null>(null);
  readonly pageSize = LIST_PAGE_SIZE;
  readonly mode = signal<'view' | 'edit' | 'withdraw' | 'complete'>('view');
  readonly busy = signal(false);
  readonly actionError = signal('');
  readonly conflict = signal(false);
  readonly success = signal('');
  justification = '';
  dissemination = '';
  feedback = '';
  satisfactionRating: number | null = null;
  readonly ratingOptions = [1, 2, 3, 4, 5];
  readonly pages = { applications: signal(1), history: signal(1) };
  readonly search = { applications: signal(''), history: signal('') };
  readonly status = signal('');
  readonly year = signal('');
  readonly sections: { id: Section; title: string; description: string }[] = [
    { id: 'applications', title: 'Active Applications', description: 'Track submitted, approved, rejected, cancelled and withdrawn applications.' },
    { id: 'history', title: 'Course History', description: 'Courses you have completed.' }
  ];
  readonly statuses = ['PENDING', 'APPROVED', 'REJECTED', 'CANCELLED', 'DELETED'];

  // 进入页面时加载本人记录，不创建示例数据。
  // Load personal records on entry without creating sample data.
  constructor() { this.load(); }

  // 失败提供重试；重新加载后两块列表都返回第一页。
  // Offer retry on failure and reset both lists to page one after loading.
  load(resetPages = true): void {
    if (this.loading()) return;
    this.loading.set(true); this.error.set('');
    const page = this;
    this.service.getMyRecords().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: function (data) { page.records.set(data.records); if (resetPages) { page.pages.applications.set(1); page.pages.history.set(1); } page.loading.set(false); },
      error: function () { page.error.set('Unable to load your applications. Please try again.'); page.loading.set(false); }
    });
  }

  // 只有 COMPLETED 进入课程历史，其余状态保留在申请记录。
  // Only COMPLETED belongs in course history; retain all other statuses in the applications list.
  filtered(section: Section): PersonalApplication[] {
    const result: PersonalApplication[] = [];
    const keyword = this.search[section]().trim().toLowerCase();
    for (const item of this.records()) {
      if ((item.status === 'COMPLETED') !== (section === 'history')) continue;
      if (!(item.courseCode + " " + item.applicationNumber + " " + item.courseName).toLowerCase().includes(keyword)) continue;
      if (section === 'applications' && this.status()) {
        if (this.status() === 'PENDING') { if (item.status !== 'APPLIED' && item.status !== 'UPDATED') continue; }
        else if (item.status !== this.status()) continue;
      }
      if (section === 'history' && this.year() && (item.completedAt ?? item.startDate).slice(0, 4) !== this.year()) continue;
      result.push(item);
    }
    result.sort(function (a, b) {
      const aDate = section === 'history' ? a.completedAt ?? a.startDate : a.submittedAt;
      const bDate = section === 'history' ? b.completedAt ?? b.startDate : b.submittedAt;
      return bDate.localeCompare(aDate) || b.applicationId - a.applicationId;
    });
    return this.sorts[section].apply(result, this.sortValue.bind(this));
  }

  // 每块列表独立限制页码，筛选后不会出现空白的越界页。
  // Clamp each list's independent page to avoid blank out-of-range pages after filtering.
  currentPage(section: Section): number { return Math.min(this.pages[section](), Math.max(1, Math.ceil(this.filtered(section).length / this.pageSize))); }

  // 每页固定最多五条，列表内不设置上下滚动容器。
  // Display at most five records per page without an internal vertical scroll container.
  visible(section: Section): PersonalApplication[] {
    const start = (this.currentPage(section) - 1) * this.pageSize;
    return this.filtered(section).slice(start, start + this.pageSize);
  }

  // 搜索和筛选仅重置所属列表，另一块保持原页码。
  // Reset only the filtered list and leave the other list's page unchanged.
  resetPage(section: Section): void { this.pages[section].set(1); }

  // 完成年份从真实已完成记录推导，按新到旧排序。
  // Derive completion-year options from actual completed records, newest first.
  get years(): string[] {
    const years = new Set<string>();
    for (const item of this.records()) if (item.status === 'COMPLETED') years.add((item.completedAt ?? item.startDate).slice(0, 4));
    return Array.from(years).sort().reverse();
  }

  // 将数据库枚举转为员工可读名称。
  // Convert stored enum values into readable labels.
  label(value: string): string {
    if (value === 'APPLIED' || value === 'UPDATED' || value === 'PENDING') return 'Pending';
    if (value === 'DELETED') return 'Withdrawn';
    return value.replaceAll('_', ' ').toLowerCase().replace(/(^| )\w/g, function (letter) { return letter.toUpperCase(); });
  }

  // 开课前待审批申请才可编辑，最终状态与时间仍由后端重新确认。
  // Only pre-start pending applications are editable; the backend rechecks state and time.
  canEdit(item: PersonalApplication): boolean {
    return item.canEdit && (item.status === 'APPLIED' || item.status === 'UPDATED');
  }

  // 开课前待审批或已批准申请可撤回，终止状态不再提供重复撤回。
  // Allow withdrawal before the start for pending or approved requests, excluding terminal states.
  canWithdraw(item: PersonalApplication): boolean {
    return item.canWithdraw && (item.status === 'APPLIED' || item.status === 'UPDATED' || item.status === 'APPROVED');
  }

  // 只有服务端确认已结束的已批准申请才能完成，不按开始日期自动归档。
  // Complete only approved applications whose period has ended according to the server; never archive based on the start date.
  canComplete(item: PersonalApplication): boolean {
    return item.status === 'APPROVED' && item.canComplete === true;
  }

  // 点击 Complete 只打开必填反馈窗口，不立即修改状态。
  // Clicking Complete only opens the required-feedback form without changing the status.
  openCompletion(item: PersonalApplication): void {
    if (!this.canComplete(item) || this.busy() || this.loading()) return;
    this.showDetails(item); this.mode.set('complete');
  }

  // 反馈校验成功后提交一次；成功响应更新本地记录并展示只读课程历史。
  // Submit once after feedback validation; a successful response updates the local record and displays read-only course history.
  complete(): void {
    const item = this.selected();
    if (!item || !this.canComplete(item) || this.mode() !== 'complete' || this.busy() || this.conflict()) return;
    const feedback = this.feedback.trim();
    if (!feedback || feedback.length > 255) { this.actionError.set('Enter your training feedback (1–255 characters).'); return; }
    if (this.satisfactionRating == null || !Number.isInteger(this.satisfactionRating) || this.satisfactionRating < 1 || this.satisfactionRating > 5) {
      this.actionError.set('Select a satisfaction rating from 1 to 5 stars.'); return;
    }
    this.busy.set(true); this.actionError.set(''); const page = this;
    this.service.completeApplication(item.applicationId, feedback, this.satisfactionRating!, item.version)
      .pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: function (result) {
          const rows: PersonalApplication[] = [];
          for (const row of page.records()) {
            rows.push(row.applicationId === result.applicationId ? { ...row, status: result.applicationStatus,
              experienceComments: result.experienceComments, satisfactionRating: result.satisfactionRating, completedAt: result.completedAt,
              version: result.version, canEdit: false, canWithdraw: false, canComplete: false } : row);
          }
          page.records.set(rows); page.busy.set(false); page.closeDetails();
          page.search.history.set(''); page.year.set(''); page.pages.history.set(1);
          page.success.set('Feedback saved. This course has moved to Course History.');
        },
        error: function (error: HttpErrorResponse) { page.handleActionError(error); }
      });
  }

  // 列表动作按状态打开编辑、撤回确认或只读详情。
  // Open editing, withdrawal confirmation or read-only details according to the record state.
  openAction(item: PersonalApplication): void {
    this.showDetails(item);
    this.mode.set(this.canEdit(item) ? 'edit' : this.canWithdraw(item) ? 'withdraw' : 'view');
  }

  // 打开原生模态窗口并填充本次记录，清理上次操作提示。
  // Open a native modal, populate the selected record and clear previous action messages.
  showDetails(item: PersonalApplication): void {
    this.selected.set(item); this.mode.set('view'); this.actionError.set(''); this.conflict.set(false);
    this.justification = item.justification; this.dissemination = item.dissemination ?? ''; this.feedback = ''; this.satisfactionRating = null;
    this.details?.nativeElement.showModal();
  }

  // 校验必填与长度；编辑不允许更换课程批次、日期或费用。
  // Validate required text and lengths; editing cannot change the course batch, dates or fees.
  save(): void {
    const item = this.selected();
    if (!item || !this.canEdit(item) || this.busy() || this.conflict()) return;
    const justification = this.justification.trim(); const dissemination = this.dissemination.trim();
    if (!justification || justification.length > 255 || dissemination.length > 1000) {
      this.actionError.set('Enter a justification (1–255 characters) and keep work dissemination within 1,000 characters.'); return;
    }
    this.busy.set(true); this.actionError.set(''); const page = this;
    this.service.updateApplication(item.applicationId, justification, dissemination || null, item.version)
      .pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: function () { page.finishAction('Application updated and awaiting review.'); },
        error: function (error: HttpErrorResponse) { page.handleActionError(error); }
      });
  }

  // 从编辑窗口进入撤回确认，不立即发送请求。
  // Enter withdrawal confirmation from editing without immediately sending a request.
  requestWithdrawal(): void {
    const item = this.selected();
    if (item && this.canWithdraw(item) && !this.busy() && !this.conflict()) { this.mode.set('withdraw'); this.actionError.set(''); }
  }

  // 确认后提交一次撤回，原额度的返还由后端事务负责。
  // Submit one confirmed withdrawal and leave original-allowance restoration to the backend transaction.
  confirmWithdrawal(): void {
    const item = this.selected();
    if (!item || !this.canWithdraw(item) || this.busy() || this.conflict()) return;
    this.busy.set(true); this.actionError.set(''); const page = this;
    this.service.withdrawApplication(item.applicationId, item.version, item.status === 'APPROVED')
      .pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: function () { page.finishAction('Application withdrawn. Reserved budget and training days have been returned.'); },
        error: function (error: HttpErrorResponse) { page.handleActionError(error); }
      });
  }

  // 成功后关闭窗口并重新查询，保留当前分页和筛选；刷新失败会单独显示。
  // Close on success and reload while retaining pages and filters; report refresh failures separately.
  private finishAction(message: string): void {
    this.busy.set(false); this.closeDetails(); this.success.set(message); this.load(false);
  }

  // 不自动重试写操作；版本冲突需要先重新加载，避免覆盖经理刚完成的审批。
  // Never automatically retry mutations; reload after version conflicts to avoid overwriting a manager's review.
  private handleActionError(error: HttpErrorResponse): void {
    this.busy.set(false);
    this.conflict.set(error.status === 409 || error.status === 403 || error.status === 404 || error.status >= 500);
    this.actionError.set(error.status === 409 ? 'This application has changed. Reload the latest record before trying again.' :
      typeof error.error?.message === 'string' ? error.error.message : 'The request could not be completed. Reload the latest record before trying again.');
    if (error.status === 0) this.conflict.set(true);
  }

  // 放弃旧表单并读取最新状态与版本号。
  // Discard the stale form and retrieve the latest state and version.
  reloadLatest(): void { if (!this.busy()) { this.closeDetails(); this.load(false); } }

  // 请求进行时阻止 Escape 关闭，避免不确定提交是否完成。
  // Prevent Escape dismissal while a request is in progress to keep its outcome clear.
  onDialogCancel(event: Event): void { if (this.busy()) event.preventDefault(); }

  // 关闭窗口后恢复触发按钮焦点，进行中的请求不能重复关闭或提交。
  // Restore focus to the triggering button when closing; do not close or resubmit an in-flight request.
  closeDetails(): void {
    if (this.busy()) return;
    this.details?.nativeElement.close(); this.selected.set(null);
  }

  // 按显示名称或真实数值排序，不按关联 ID 或格式化货币文本排序。
  // Sort displayed names or numeric values, not foreign IDs or formatted currency text.
  sortValue(row: PersonalApplication, key: string): SortValue {
    if (key === 'completedAt') return row.completedAt ?? row.startDate;
    if (key === 'capacity') return [row.enrolledCount, row.batchSize];
    if (key === 'status') return this.label(row.status);
    return valueAt(row, key);
  }
}
