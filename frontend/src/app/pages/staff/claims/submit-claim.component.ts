import { ValidateFormDirective, ValidationFieldDirective } from '../../../directives/validate-form.directive';
import { IconComponent } from '../../../components/icon/icon.component';
import { RetryButtonComponent } from '../../../components/retry-button/retry-button.component';
import { Component, DestroyRef, ElementRef, ViewChild, inject, signal } from '@angular/core';
import { CurrencyPipe, DatePipe } from '@angular/common';
import { FormsModule, NgForm } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { forkJoin } from 'rxjs';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { CourseApplicationService } from '../../../services/course-application.service';
import { CourseFeeClaimService } from '../../../services/course-fee-claim.service';
import type { PersonalApplication } from '../../../models/personal-application.model';

@Component({
  selector: 'app-submit-claim', standalone: true,
  imports: [ValidateFormDirective, ValidationFieldDirective, IconComponent, RetryButtonComponent, FormsModule, CurrencyPipe, DatePipe],
  templateUrl: './submit-claim.component.html', styleUrl: './submit-claim.component.scss'
})
export class SubmitClaimComponent {
  private readonly applications = inject(CourseApplicationService);
  private readonly claims = inject(CourseFeeClaimService);
  private readonly destroyRef = inject(DestroyRef);
  @ViewChild('claimForm') private form?: NgForm;
  @ViewChild('receiptInput') private receiptInput?: ElementRef<HTMLInputElement>;
  @ViewChild('certificateInput') private certificateInput?: ElementRef<HTMLInputElement>;
  readonly eligibleCourses = signal<PersonalApplication[]>([]);
  readonly loading = signal(false);
  readonly submitting = signal(false);
  readonly loadError = signal('');
  readonly submitError = signal('');
  readonly success = signal('');
  readonly errors = signal<Record<string, string>>({});
  readonly needsRefresh = signal(false);
  readonly maxFileBytes = 10 * 1024 * 1024;
  applicationId = '';
  amount = '';
  personallyPaid = false;
  receipt: File | null = null;
  certificate: File | null = null;

  // 进入表单时读取真实课程与本人报销，避免提供重复提交的课程。
  // Read real applications and personal claims on entry to exclude already-claimed courses.
  constructor() { this.loadCourses(); }

  // 两份数据均加载成功后才允许提交；刷新结果不确定的请求时重新核对报销记录。
  // Enable submission only after both queries succeed; reconcile claims when refreshing an uncertain result.
  loadCourses(): void {
    if (this.loading() || this.submitting()) return;
    this.loading.set(true); this.loadError.set(''); const page = this;
    forkJoin({ applications: this.applications.getMyRecords(), claims: this.claims.getMyClaims() })
      .pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: function (data) {
          const claimed = new Set<number>(); for (const claim of data.claims) if (claim.status !== 'WITHDRAWN') claimed.add(claim.applicationId);
          const eligible: PersonalApplication[] = [];
          for (const item of data.applications.records) {
            if (item.status === 'COMPLETED' && item.categoryName !== 'INTERNAL' && item.courseFee > 0 && !claimed.has(item.applicationId)) eligible.push(item);
          }
          page.eligibleCourses.set(eligible); page.loading.set(false); page.needsRefresh.set(false); page.submitError.set('');
          if (page.applicationId && !page.selectedCourse) {
            page.reset(false); page.success.set('The selected course already has a claim or is no longer eligible. The course options have been refreshed.');
          }
        },
        error: function () { page.loading.set(false); page.loadError.set('Unable to load eligible courses. Please try again.'); }
      });
  }

  // 从服务端返回的可选课程中读取详情，不相信任意输入的申请 ID。
  // Read details from eligible server-returned records rather than trusting an arbitrary application ID.
  get selectedCourse(): PersonalApplication | null {
    for (const item of this.eligibleCourses()) if (String(item.applicationId) === this.applicationId) return item;
    return null;
  }

  // 更换课程时清空该课程对应的金额和附件，避免混用不同课程的凭证。
  // Clear the amount and evidence when changing courses to avoid mixing receipts between courses.
  changeCourse(value: string): void {
    if (this.submitting()) return;
    this.applicationId = value; this.amount = ''; this.personallyPaid = false;
    this.clearFiles(); this.errors.set({}); this.submitError.set(''); this.success.set('');
  }

  // 文件选择后检查类型、空文件和大小，真正的文件内容由后端再次验证。
  // Check type, emptiness and size after selection; the backend validates the actual file contents again.
  chooseFile(kind: 'receipt' | 'certificate', event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0] ?? null;
    const errors = { ...this.errors() }; delete errors[kind];
    if (kind === 'receipt') this.receipt = null; else this.certificate = null;
    if (file) {
      const message = this.fileError(file);
      if (message) { errors[kind] = message; input.value = ''; }
      else if (kind === 'receipt') this.receipt = file; else this.certificate = file;
    }
    this.errors.set(errors);
  }

  // 单个附件必须是非空 PDF、PNG 或 JPEG，且不超过现有后端的 10 MB 限制。
  // Each attachment must be a nonempty PDF, PNG or JPEG within the current backend's 10 MB limit.
  private fileError(file: File): string {
    if (file.size === 0) return 'Choose a nonempty file.';
    if (file.size > this.maxFileBytes) return 'The file must be 10 MB or smaller.';
    if (!['application/pdf', 'image/png', 'image/jpeg'].includes(file.type)) return 'Choose a PDF, PNG or JPEG file.';
    return '';
  }

  // 验证金额精度与课程费用上限，以及本人付款确认和两份必需附件。
  // Validate decimal precision, the course-fee cap, personal-payment confirmation and both required attachments.
  private validate(): boolean {
    const errors: Record<string, string> = {}; const course = this.selectedCourse;
    if (!course) errors['applicationId'] = 'Select an eligible completed course.';
    const text = String(this.amount).trim();
    const value = Number(text);
    if (!/^\d{1,8}(\.\d{1,2})?$/.test(text) || !Number.isFinite(value) || value <= 0) errors['amount'] = 'Enter an amount greater than zero, with up to two decimal places.';
    else if (course && Math.round(value * 100) > Math.round(course.courseFee * 100)) errors['amount'] = 'The claim amount cannot exceed the course fee.';
    if (!this.personallyPaid) errors['personallyPaid'] = 'Please confirm that you personally paid the course fee.';
    for (const kind of ['receipt', 'certificate'] as const) {
      const file = this[kind];
      if (!file) errors[kind] = kind === 'receipt' ? 'Upload your receipt.' : 'Upload your completion certificate.';
      else { const message = this.fileError(file); if (message) errors[kind] = message; }
    }
    this.errors.set(errors); return Object.keys(errors).length === 0;
  }

  // 校验成功后只发送一次请求；提交期间禁用表单和 Reset。
  // Send one validated request and disable the form and Reset while submission is in progress.
  submit(): void {
    if (this.submitting() || this.loading() || this.loadError() || this.needsRefresh()) return;
    this.submitError.set(''); this.success.set('');
    if (!this.validate()) return;
    const id = this.selectedCourse!.applicationId; const page = this;
    this.submitting.set(true);
    this.claims.submitClaim(id, Number(this.amount), this.personallyPaid, this.receipt!, this.certificate!)
      .pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: function (claim) {
          const remaining: PersonalApplication[] = [];
          for (const course of page.eligibleCourses()) if (course.applicationId !== id) remaining.push(course);
          page.eligibleCourses.set(remaining); page.submitting.set(false); page.reset(false);
          page.success.set('Claim ' + claim.claimNumber + ' submitted successfully. It is now awaiting approval.');
        },
        error: function (error: HttpErrorResponse) {
          page.submitting.set(false);
          const uncertain = error.status === 0 || error.status >= 500 || error.status === 409;
          page.needsRefresh.set(uncertain);
          if (uncertain) page.submitError.set('The submission could not be confirmed, or this course already has a claim. Refresh the course options before trying again.');
          else if (error.status === 413) page.submitError.set('The upload is too large. Each attachment must be 10 MB or smaller.');
          else page.submitError.set(typeof error.error?.message === 'string' ? error.error.message : 'Unable to submit your claim. Check the fields and attachments, then try again.');
        }
      });
  }

  // 清除内存中的附件和浏览器文件输入框，确保 Reset 后不会上传旧文件。
  // Clear both file references and browser inputs so Reset cannot leave stale uploads behind.
  private clearFiles(): void {
    this.receipt = null; this.certificate = null;
    if (this.receiptInput) this.receiptInput.nativeElement.value = '';
    if (this.certificateInput) this.certificateInput.nativeElement.value = '';
  }

  // Reset 清空全部填写内容与校验提示，保留可选课程；不改变数据库记录。
  // Reset all entered values and validation messages, preserving course options and database records.
  reset(clearNotice = true): void {
    if (this.submitting()) return;
    this.applicationId = ''; this.amount = ''; this.personallyPaid = false;
    this.clearFiles(); this.errors.set({});
    if (!this.needsRefresh()) this.submitError.set('');
    if (clearNotice) this.success.set('');
    this.form?.resetForm({ applicationId: '', amount: '', personallyPaid: false });
  }
}
