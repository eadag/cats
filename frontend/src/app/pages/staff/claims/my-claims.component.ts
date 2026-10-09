import { ValidateFormDirective, ValidationFieldDirective } from '../../../directives/validate-form.directive';
import { IconComponent } from '../../../components/icon/icon.component';
import { ListSort } from '../../../components/sorting/list-sort';
import { SortHeaderComponent } from '../../../components/sorting/sort-header.component';
import { LIST_PAGE_SIZE } from '../../../components/pagination/pagination.config';
import { RetryButtonComponent } from '../../../components/retry-button/retry-button.component';
import { Component, DestroyRef, ElementRef, ViewChild, inject, signal } from '@angular/core';
import { CurrencyPipe, DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { forkJoin, Subscription } from 'rxjs';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { PaginationComponent } from '../../../components/pagination/pagination.component';
import { CourseFeeClaimService } from '../../../services/course-fee-claim.service';
import { CourseApplicationService } from '../../../services/course-application.service';
import type { CourseFeeClaim, ClaimAttachment } from '../../../models/course-fee-claim.model';

type Section = 'pending' | 'history';
interface ClaimRow extends CourseFeeClaim { courseId: number | null; courseCode: string; courseName: string; courseFee: number | null; }

@Component({
  selector: 'app-my-claims', standalone: true,
  imports: [ValidateFormDirective, ValidationFieldDirective, IconComponent, SortHeaderComponent, RetryButtonComponent, CurrencyPipe, DatePipe, FormsModule, PaginationComponent],
  templateUrl: './my-claims.component.html', styleUrl: './my-claims.component.scss'
})
export class MyClaimsComponent {
  readonly sorts = { pending: new ListSort('submittedAt', 'descending'), history: new ListSort('submittedAt', 'descending') };

  private readonly service = inject(CourseFeeClaimService);
  private readonly applications = inject(CourseApplicationService);
  private readonly destroyRef = inject(DestroyRef);
  @ViewChild('editor') private editor?: ElementRef<HTMLDialogElement>;
  @ViewChild('receiptInput') private receiptInput?: ElementRef<HTMLInputElement>;
  @ViewChild('certificateInput') private certificateInput?: ElementRef<HTMLInputElement>;
  private evidenceRequest?: Subscription;
  readonly records = signal<ClaimRow[]>([]);
  readonly loading = signal(false);
  readonly error = signal('');
  readonly success = signal('');
  readonly selected = signal<ClaimRow | null>(null);
  readonly mode = signal<'edit' | 'withdraw' | 'details'>('edit');
  readonly busy = signal(false);
  readonly evidenceLoading = signal(false);
  readonly evidenceError = signal('');
  readonly evidence = signal<ClaimAttachment[]>([]);
  readonly actionError = signal('');
  readonly conflict = signal(false);
  readonly pages = { pending: signal(1), history: signal(1) };
  readonly search = { pending: signal(''), history: signal('') };
  readonly historyStatus = signal('');
  readonly sections: { id: Section; title: string; description: string }[] = [
    { id: 'pending', title: 'Pending Claims', description: 'Edit or withdraw your claims while they are awaiting approval.' },
    { id: 'history', title: 'Claim History', description: 'Approved, reimbursed, rejected and withdrawn claims. These records are read-only.' }
  ];
  readonly pageSize = LIST_PAGE_SIZE;
  amount = '';
  receipt: File | null = null;
  certificate: File | null = null;

  // 加载真实报销及对应课程名称，不使用演示记录。
  // Load real claims and their course names without demo records.
  constructor() { this.load(); }

  // 两块区域始终显示；两份查询成功后才展示数据行，失败不能误显示为没有记录。
  // Keep both sections visible; display data rows only after both queries succeed, distinguishing failures from empty records.
  load(): void {
    if (this.loading() || this.busy()) return;
    this.loading.set(true); this.error.set(''); const page = this;
    forkJoin({ claims: this.service.getMyClaims(), applications: this.applications.getMyRecords() })
      .pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: function (data) {
          const rows: ClaimRow[] = [];
          for (const claim of data.claims) {
            let name = 'Application ' + claim.applicationNumber; let fee: number | null = null;
            let courseId: number | null = null; let courseCode = '—';
            for (const application of data.applications.records) if (application.applicationId === claim.applicationId) { name = application.courseName; fee = application.courseFee; courseId = application.courseId; courseCode = application.courseCode; break; }
            rows.push({ ...claim, courseId, courseCode, courseName: name, courseFee: fee });
          }
          page.records.set(rows); page.loading.set(false);
        },
        error: function () { page.loading.set(false); page.error.set('Unable to load your claims. Please try again.'); }
      });
  }

  // 只有 SUBMITTED 放在上方，其余状态进入无操作按钮的历史列表。
  // Keep only SUBMITTED above; all other states belong in history without action buttons.
  filtered(section: Section): ClaimRow[] {
    const rows: ClaimRow[] = []; const keyword = this.search[section]().trim().toLowerCase();
    for (const item of this.records()) {
      if ((item.status === 'SUBMITTED') !== (section === 'pending')) continue;
      if (!item.courseName.toLowerCase().includes(keyword) && !(item.courseCode + " " + item.claimNumber + " " + item.applicationNumber).toLowerCase().includes(keyword)) continue;
      if (section === 'history' && this.historyStatus() && item.status !== this.historyStatus()) continue;
      rows.push(item);
    }
    rows.sort(function (a, b) { return b.submittedAt.localeCompare(a.submittedAt) || b.claimId - a.claimId; });
    return this.sorts[section].apply(rows);
  }

  // 两块列表独立控制页码，删除或筛选后自动限制有效范围。
  // Control each list's page independently and clamp the range after changes or filtering.
  currentPage(section: Section): number { return Math.min(this.pages[section](), Math.max(1, Math.ceil(this.filtered(section).length / this.pageSize))); }

  // 每页最多五行，不设置列表内部滚动条。
  // Show at most five rows per page without internal list scrollbars.
  visible(section: Section): ClaimRow[] { const start = (this.currentPage(section) - 1) * this.pageSize; return this.filtered(section).slice(start, start + this.pageSize); }

  // 将状态枚举转换为英文界面文案。
  // Convert enum states to English interface labels.
  label(value: string): string { return value.charAt(0) + value.slice(1).toLowerCase(); }

  // 历史记录不能打开操作窗口；每次打开时清除上一次的输入和错误。
  // Historical records cannot open actions; clear previous input and errors on every open.
  open(item: ClaimRow, mode: 'edit' | 'withdraw'): void {
    if (item.status !== 'SUBMITTED' || this.busy() || this.loading() || this.error()) return;
    this.selected.set(item); this.mode.set(mode); this.amount = String(item.claimAmount);
    this.clearFiles(); this.actionError.set(''); this.evidenceError.set(''); this.evidence.set([]); this.conflict.set(false);
    this.editor?.nativeElement.showModal();
    if (mode === 'edit') this.loadEvidence();
  }

  // 历史记录只打开只读详情，复用现有附件接口，不提供修改或撤回操作。
  // Open history in read-only mode using existing evidence endpoints, without edit or withdrawal actions.
  openDetails(item: ClaimRow): void {
    if (item.status === 'SUBMITTED' || this.busy() || this.loading() || this.error()) return;
    this.selected.set(item); this.mode.set('details'); this.clearFiles();
    this.actionError.set(''); this.evidenceError.set(''); this.evidence.set([]); this.conflict.set(false);
    this.editor?.nativeElement.showModal(); this.loadEvidence();
  }

  // 编辑及查看详情时读取附件；取消旧请求，防止重新打开同一记录时混入旧响应。
  // Load evidence for editing or viewing; cancel old requests so reopening a record cannot mix responses.
  loadEvidence(): void {
    const item = this.selected(); if (!item) return;
    this.evidenceRequest?.unsubscribe();
    this.evidenceLoading.set(true); this.evidenceError.set(''); const page = this;
    this.evidenceRequest = this.service.getAttachments(item.claimId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: function (files) { if (page.selected() !== item) return; page.evidence.set(files); page.evidenceLoading.set(false); },
      error: function () { if (page.selected() !== item) return; page.evidenceLoading.set(false); page.evidenceError.set('Unable to load the current attachments. Please try again.'); }
    });
  }

  // 显示当前附件名称；未上传替换文件时后端保留原文件。
  // Display the current filename; the backend retains it when no replacement is uploaded.
  currentFile(kind: 'receipt' | 'certificate'): string {
    const type = kind === 'receipt' ? 'RECEIPT' : 'COMPLETION_CERTIFICATE'; let name = 'No current file';
    for (const file of this.evidence()) if (file.attachmentType === type) name = file.fileName;
    return name;
  }

  // 限制替换附件格式及大小，文件内容由后端再次检查。
  // Limit replacement file format and size; the backend checks file content again.
  chooseFile(kind: 'receipt' | 'certificate', event: Event): void {
    if (this.busy()) return;
    const input = event.target as HTMLInputElement; const file = input.files?.[0] ?? null; this[kind] = null;
    if (file && (!file.size || file.size > 10485760 || !['application/pdf', 'image/png', 'image/jpeg'].includes(file.type))) {
      input.value = ''; this.actionError.set('Choose a nonempty PDF, PNG or JPEG file up to 10 MB.'); return;
    }
    this[kind] = file; this.actionError.set('');
  }

  // 金额及可选附件统一保存；保持待审批状态，不重新扣除培训额度。
  // Save the amount and optional evidence together, retaining pending status without reserving allowance again.
  save(): void {
    const item = this.selected();
    if (!item || this.mode() !== 'edit' || item.status !== 'SUBMITTED' || this.busy() || this.conflict() || this.evidenceLoading() || this.evidenceError()) return;
    const amount = Number(this.amount);
    if (!/^\d{1,8}(\.\d{1,2})?$/.test(this.amount.trim()) || amount <= 0 || !Number.isFinite(amount) || (item.courseFee !== null && Math.round(amount * 100) > Math.round(item.courseFee * 100))) {
      this.actionError.set('Enter a positive amount with up to two decimal places, no greater than the course fee.'); return;
    }
    this.busy.set(true); this.actionError.set(''); const page = this;
    this.service.updateClaim(item.claimId, amount, item.version, this.receipt, this.certificate).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: function (claim) { page.applyResult(claim, 'Your claim has been updated and is awaiting approval.'); },
      error: function (error: HttpErrorResponse) { page.handleError(error); }
    });
  }

  // 用户明确确认后才发送撤回；成功后该记录移动到历史。
  // Send withdrawal only after explicit confirmation; move the successful result into history.
  withdraw(): void {
    const item = this.selected(); if (!item || item.status !== 'SUBMITTED' || this.mode() !== 'withdraw' || this.busy() || this.conflict()) return;
    this.busy.set(true); this.actionError.set(''); const page = this;
    this.service.withdrawClaim(item.claimId, item.version).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: function (claim) { page.applyResult(claim, 'Claim withdrawn. You can submit a new claim for this course from Submit Claim.'); },
      error: function (error: HttpErrorResponse) { page.handleError(error); }
    });
  }

  // 成功后更新本地记录并关闭窗口，不依赖第二次查询才能展示正确状态。
  // Update the local record and close the dialog on success without relying on a second query for the correct state.
  private applyResult(claim: CourseFeeClaim, message: string): void {
    const rows: ClaimRow[] = [];
    for (const item of this.records()) rows.push(item.claimId === claim.claimId ? { ...item, ...claim } : item);
    this.records.set(rows); this.busy.set(false); this.close(); this.success.set(message);
  }

  // 冲突或结果不确定时禁止继续写入旧记录，要求关闭并刷新。
  // Prevent further stale writes after conflicts or uncertain results; require closing and reloading.
  private handleError(error: HttpErrorResponse): void {
    this.busy.set(false);
    if (error.status === 409 || error.status === 0 || error.status >= 500) {
      this.conflict.set(true); this.actionError.set('The claim may have changed or the result could not be confirmed. Close this window and refresh the list before trying again.');
    } else this.actionError.set(typeof error.error?.message === 'string' ? error.error.message : 'Unable to save this change. Please try again.');
  }

  // 清空文件引用及原生输入框，避免下一次编辑误用旧附件。
  // Clear file references and native inputs so another edit cannot reuse stale attachments.
  private clearFiles(): void {
    this.receipt = null; this.certificate = null;
    if (this.receiptInput) this.receiptInput.nativeElement.value = '';
    if (this.certificateInput) this.certificateInput.nativeElement.value = '';
  }

  // 保存期间不允许关闭；普通关闭不修改数据库。
  // Prevent closing during a save; normal closing does not change the database.
  close(): void {
    if (this.busy()) return;
    const reload = this.conflict();
    this.evidenceRequest?.unsubscribe();
    this.editor?.nativeElement.close(); this.selected.set(null); this.evidenceLoading.set(false); this.clearFiles();
    if (reload) this.load();
  }

  // Escape 统一经过关闭逻辑，提交期间保持窗口打开。
  // Route Escape through the close logic and keep the dialog open during submission.
  onCancel(event: Event): void { event.preventDefault(); this.close(); }
}
