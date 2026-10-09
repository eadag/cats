import { ValidateFormDirective, ValidationFieldDirective } from '../../../directives/validate-form.directive';
import { IconComponent } from '../../../components/icon/icon.component';
import { ListSort } from '../../../components/sorting/list-sort';
import { SortHeaderComponent } from '../../../components/sorting/sort-header.component';
import { SortControlComponent } from '../../../components/sorting/sort-control.component';
import { LIST_PAGE_SIZE } from '../../../components/pagination/pagination.config';
import { RetryButtonComponent } from '../../../components/retry-button/retry-button.component';
import { Component, DestroyRef, ElementRef, ViewChild, inject, signal } from '@angular/core';
import { CurrencyPipe, DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subscription } from 'rxjs';
import type { ClaimAttachment } from '../../../models/course-fee-claim.model';
import { PaginationComponent } from '../../../components/pagination/pagination.component';
import { ClaimApprovalService } from '../../../services/claim-approval.service';
import type { TeamClaim } from '../../../models/team-claim.model';

type Section = 'pending' | 'history';

@Component({
  selector: 'app-claim-approvals', standalone: true,
  imports: [ValidateFormDirective, ValidationFieldDirective, IconComponent, SortHeaderComponent, SortControlComponent, RetryButtonComponent, CurrencyPipe, DatePipe, FormsModule, PaginationComponent],
  templateUrl: './claim-approvals.component.html', styleUrl: './claim-approvals.component.scss'
})
export class ClaimApprovalsComponent {
  readonly sorts = { pending: new ListSort('submittedAt'), history: new ListSort('reviewedAt', 'descending') };
  readonly documentSort = new ListSort('uploadedAt');

  private readonly service = inject(ClaimApprovalService);
  private readonly destroyRef = inject(DestroyRef);
  @ViewChild('details') private details?: ElementRef<HTMLDialogElement>;
  readonly records = signal<TeamClaim[]>([]);
  readonly loading = signal(false);
  readonly error = signal('');
  readonly success = signal('');
  readonly selected = signal<TeamClaim | null>(null);
  readonly busy = signal(false);
  readonly actionError = signal('');
  readonly needsReload = signal(false);
  readonly submitting = signal<'approve' | 'reject' | null>(null);
  readonly pageSize = LIST_PAGE_SIZE;
  readonly pages = { pending: signal(1), history: signal(1) };
  readonly search = { pending: signal(''), history: signal('') };
  readonly decisionFilter = signal('');
  readonly sections: { id: Section; title: string; description: string }[] = [
    { id: 'pending', title: 'Pending Claims', description: 'Review reimbursement requests and supporting documents from your direct reports.' },
    { id: 'history', title: 'Approval History', description: 'Review decisions for your direct reports. Reimbursed claims retain their original approval decision.' }
  ];
  private evidenceRequest?: Subscription;
  private downloadRequest?: Subscription;
  readonly attachments = signal<ClaimAttachment[]>([]);
  readonly evidenceLoading = signal(false);
  readonly evidenceError = signal('');
  readonly attachmentPage = signal(1);
  readonly downloading = signal<number | null>(null);
  readonly downloadError = signal('');
  private readonly downloadUrls = new Set<string>();
  comment = '';

  // 进入页面即读取真实团队报销记录，不生成示例报销。
  // Load real team records on entry without generating sample claims.
  constructor() {
    this.load();
    const page = this;
    this.destroyRef.onDestroy(function () { for (const url of page.downloadUrls) URL.revokeObjectURL(url); });
  }

  // 查询失败保留两个列表结构，但隐藏过期记录并提供重试。
  // Retain both list sections after failure while hiding stale rows and offering retry.
  load(): void {
    if (this.loading() || this.busy()) return;
    this.loading.set(true); this.error.set(''); this.records.set([]);
    const page = this;
    this.service.getRecords().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: function (records) { page.records.set(records); page.loading.set(false); },
      error: function (error: HttpErrorResponse) {
        page.error.set(error.status === 403 ? 'You do not have permission to view team approvals.' : 'Unable to load team claims. Please try again.');
        page.loading.set(false);
      }
    });
  }

  // 只有 SUBMITTED 状态允许经理审批。
  // Only SUBMITTED claims allow manager review.
  isPending(item: TeamClaim): boolean { return item.status === 'SUBMITTED'; }

  // 历史只包含有真实审批决定的记录；未审批即撤回的报销不视为审批历史。
  // History contains genuine review decisions; claims withdrawn before review are not approval history.
  filtered(section: Section): TeamClaim[] {
    const keyword = this.search[section]().trim().toLowerCase(); const result: TeamClaim[] = [];
    for (const item of this.records()) {
      if (section === 'pending' ? !this.isPending(item) : !item.decision) continue;
      if (!item.application.employeeName.toLowerCase().includes(keyword) && !(item.application.courseCode + " " + item.claimNumber + " " + item.application.applicationNumber + " " + item.application.employeeNumber + " " + item.application.courseName).toLowerCase().includes(keyword)) continue;
      if (section === 'history' && this.decisionFilter() && item.decision !== this.decisionFilter()) continue;
      result.push(item);
    }
    result.sort(function (a, b) {
      if (section === 'pending') return a.submittedAt.localeCompare(b.submittedAt) || a.claimId - b.claimId;
      return (b.reviewedAt ?? '').localeCompare(a.reviewedAt ?? '') || b.claimId - a.claimId;
    });
    return this.sorts[section].apply(result);
  }

  // 筛选或审批后列表变短时限制页码，避免空白的越界页。
  // Clamp page numbers after filtering or review so shrinking lists do not leave out-of-range pages.
  currentPage(section: Section): number { return Math.max(1, Math.min(this.pages[section](), Math.ceil(this.filtered(section).length / this.pageSize) || 1)); }

  // 两块列表分别以五条为一页，不使用内部列表滚动。
  // Page each list independently with five records per page and no internal list scrolling.
  visible(section: Section): TeamClaim[] {
    const start = (this.currentPage(section) - 1) * this.pageSize; return this.filtered(section).slice(start, start + this.pageSize);
  }

  // 用户更改搜索或筛选时只重置所属列表。
  // Reset only the relevant list when its search or filter changes.
  resetPage(section: Section): void { this.pages[section].set(1); }

  // 固定枚举转为英文可读名称，不更改服务端保存的值。
  // Format fixed enums into readable English without changing their stored values.
  label(value: string): string {
    if (value === 'SUBMITTED') return 'Pending';
    return value.replaceAll('_', ' ').toLowerCase().replace(/(^| )\w/g, function (letter) { return letter.toUpperCase(); });
  }

  // Review 打开审批表单；Details 打开只读历史，并清理上次输入。
  // Review opens the review form; Details opens read-only history and clears the previous input.
  open(item: TeamClaim): void {
    if (this.loading() || this.busy() || this.error()) return;
    this.selected.set(item); this.comment = ''; this.actionError.set(''); this.needsReload.set(false); this.success.set('');
    this.details?.nativeElement.showModal(); this.loadEvidence();
  }

  // 每次打开或重试都取消旧附件请求，过期版本必须重新打开列表记录。
  // Cancel stale evidence requests on open or retry and require a fresh list record when versions differ.
  loadEvidence(): void {
    const item = this.selected(); if (!item || this.busy()) return;
    this.evidenceRequest?.unsubscribe(); this.attachments.set([]); this.evidenceError.set('');
    this.downloadError.set(''); this.evidenceLoading.set(true); this.attachmentPage.set(1);
    const page = this;
    this.evidenceRequest = this.service.getEvidence(item.claimId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: function (data) {
        page.evidenceLoading.set(false);
        if (data.claim.version !== item.version || data.claim.status !== item.status) {
          page.needsReload.set(true); page.actionError.set('This claim has changed. Reload the latest record and review its evidence again.'); return;
        }
        page.attachments.set(data.attachments);
      },
      error: function () { page.evidenceLoading.set(false); page.evidenceError.set('Unable to load supporting documents. Retry before reviewing this claim.'); }
    });
  }

  // 缺少必需凭证时不能批准，但可以填写原因拒绝。
  // Missing required evidence prevents approval but still permits rejection with a reason.
  get hasEvidence(): boolean {
    let receipt = false; let certificate = false;
    for (const file of this.attachments()) {
      if (file.attachmentType === 'RECEIPT') receipt = true;
      if (file.attachmentType === 'COMPLETION_CERTIFICATE') certificate = true;
    }
    return receipt && certificate;
  }

  // 附件列表也采用页码翻页，每页最多五条。
  // Paginate evidence too, with at most five attachments per page.
  get visibleAttachments(): ClaimAttachment[] {
    const start = (this.attachmentPage() - 1) * this.pageSize; return this.documentSort.apply(this.attachments()).slice(start, start + this.pageSize);
  }

  // 下载文件供经理检查，不在页面中执行或嵌入文件内容。
  // Download evidence for inspection without executing or embedding its contents in the page.
  download(file: ClaimAttachment): void {
    if (this.downloading() !== null || this.busy() || this.needsReload()) return;
    this.downloading.set(file.attachmentId); this.downloadError.set(''); const page = this;
    this.downloadRequest = this.service.download(file.attachmentId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: function (blob) {
        const url = URL.createObjectURL(blob); page.downloadUrls.add(url);
        const link = document.createElement('a'); link.href = url; link.download = file.fileName;
        document.body.appendChild(link); link.click(); link.remove(); page.downloading.set(null);
        setTimeout(function () { URL.revokeObjectURL(url); page.downloadUrls.delete(url); }, 1000);
      },
      error: function () { page.downloading.set(null); page.downloadError.set('Unable to download this document. Retry or reload the latest claim.'); }
    });
  }

  // 意见对批准和拒绝均必填；携带旧版本提交，避免审批员工未确认的新金额或附件。
  // Require a comment for approval and rejection and submit the displayed version to protect newer amount or evidence edits.
  review(decision: 'approve' | 'reject'): void {
    const item = this.selected();
    if (!item || !this.isPending(item) || this.busy() || this.needsReload() || this.loading() || this.evidenceLoading() || !!this.evidenceError()) return;
    if (decision === 'approve' && !this.hasEvidence) { this.actionError.set('A receipt and completion certificate are required for approval.'); return; }
    const comment = this.comment.trim();
    if (!comment || comment.length > 255) { this.actionError.set('Enter a review comment (1–255 characters).'); return; }
    this.busy.set(true); this.submitting.set(decision); this.actionError.set(''); const page = this;
    this.service.review(item.claimId, decision, comment, item.version).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: function () {
        page.busy.set(false); page.submitting.set(null); page.close();
        page.success.set(decision === 'approve' ? 'Claim approved. Payment will be recorded by an administrator.' : 'Claim rejected. The completed course and training allowance remain unchanged.');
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
    if (error.status === 409) this.actionError.set('This claim has changed. Reload the latest record before reviewing it again.');
    else if (error.status === 0 || error.status >= 500) this.actionError.set('The result could not be confirmed. Reload the latest record before trying again.');
    else if (error.status === 403) this.actionError.set('You are no longer allowed to review this claim. Reload the list.');
    else if (error.status === 404) this.actionError.set('This claim is no longer available. Reload the list.');
    else if (error.status === 400) this.actionError.set(typeof error.error?.message === 'string' ? error.error.message : 'The claim could not be reviewed. Check your comment or reload the list.');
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
    this.evidenceRequest?.unsubscribe(); this.downloadRequest?.unsubscribe(); this.downloading.set(null);
    this.attachments.set([]); this.evidenceLoading.set(false); this.evidenceError.set(''); this.downloadError.set('');
    const refresh = this.needsReload(); this.needsReload.set(false);
    this.details?.nativeElement.close(); this.selected.set(null); this.comment = ''; this.actionError.set('');
    if (refresh) this.load();
  }
}
