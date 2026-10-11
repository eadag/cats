import { TestBed } from '@angular/core/testing';
import { HttpErrorResponse } from '@angular/common/http';
import { of, Subject } from 'rxjs';
import { SubmitClaimComponent } from './submit-claim.component';
import { CourseApplicationService } from '../../../services/course-application.service';
import { CourseFeeClaimService } from '../../../services/course-fee-claim.service';
import type { PersonalApplication } from '../../../models/personal-application.model';

// 使用隔离数据验证资格规则，不创建真实报销。
// Verify eligibility using isolated data without creating real claims.
function record(id: number): PersonalApplication {
  return { courseId: 1, courseCode: 'CRS-' + String(1).padStart(6, '0'), applicationNumber: 'APP-' + String(id).padStart(6, '0'), applicationId: id, courseName: 'Course ' + id, domainName: 'TECHNOLOGY', categoryName: 'EXTERNAL', providerName: 'Provider', startDate: '2026-01-05', startTime: '09:00:00', trainingDays: 1, batchSize: 20, enrolledCount: 3, courseFee: 100, status: 'COMPLETED', justification: 'Learn', dissemination: null, reviewComment: null, experienceComments: null, submittedAt: '2026-01-01T10:00:00', completedAt: '2026-01-06T10:00:00', version: 1, canEdit: false, canWithdraw: false, canComplete: false };
}
class ClaimStub {
  response = new Subject<any>();
  calls: unknown[][] = [];
  claimed = [{ applicationId: 4, status: 'REJECTED' }];
  // 返回已有报销，用于检查唯一报销限制。
  // Return existing claims to check the single-claim constraint.
  getMyClaims() { return of(this.claimed); }
  // 延迟响应，用于测试重复点击和失败恢复。
  // Delay responses to test repeated clicks and failure recovery.
  submitClaim(...args: unknown[]) { this.calls.push(args); return this.response; }
}
// 填入有效数据，附件只存在于测试内存中。
// Fill valid values with attachments that exist only in test memory.
function fill(page: SubmitClaimComponent): void {
  page.applicationId = '1'; page.amount = '80.50'; page.personallyPaid = true;
  page.receipt = new File(['receipt'], 'receipt.pdf', { type: 'application/pdf' });
  page.certificate = new File(['certificate'], 'certificate.png', { type: 'image/png' });
}

describe('Submit Claim', function () {
  let claims: ClaimStub;
  beforeEach(function () {
    claims = new ClaimStub();
    const records = [record(1), { ...record(2), status: 'APPROVED' }, { ...record(3), categoryName: 'INTERNAL' }, record(4), { ...record(5), courseFee: 0 }];
    TestBed.configureTestingModule({ imports: [SubmitClaimComponent], providers: [
      { provide: CourseApplicationService, useValue: { getMyRecords: function () { return of({ records }); } } },
      { provide: CourseFeeClaimService, useValue: claims }
    ] });
  });
  it('offers only completed paid non-internal courses without any existing claim', function () {
    const page = TestBed.createComponent(SubmitClaimComponent).componentInstance;
    expect(page.eligibleCourses().length).toBe(1); expect(page.eligibleCourses()[0].applicationId).toBe(1);
  });
  // 已撤回记录不再阻止同一课程重新提交，被拒绝记录仍不能重复创建。
  // Withdrawn records no longer block resubmission; rejected records still prevent duplicates.
  it('offers a course again when its only previous claim was withdrawn', function () {
    claims.claimed = [{ applicationId: 1, status: 'WITHDRAWN' }, { applicationId: 4, status: 'REJECTED' }];
    const page = TestBed.createComponent(SubmitClaimComponent).componentInstance;
    expect(page.eligibleCourses().length).toBe(1); expect(page.eligibleCourses()[0].applicationId).toBe(1);
  });
  it('rejects missing evidence, absent confirmation and invalid amounts', function () {
    const page = TestBed.createComponent(SubmitClaimComponent).componentInstance;
    page.applicationId = '1'; page.amount = '101'; page.submit();
    expect(Object.keys(page.errors()).sort()).toEqual(['amount', 'certificate', 'personallyPaid', 'receipt']);
    fill(page); page.amount = '0'; page.submit(); expect(page.errors()['amount']).toBeTruthy();
    page.amount = '1.001'; page.submit(); expect(page.errors()['amount']).toBeTruthy();
    expect(claims.calls.length).toBe(0);
  });
  // 未勾选时错误独立显示在整行说明下方；勾选后清除提示并允许提交。
  // Show unchecked-confirmation feedback below the whole label, then clear it and allow submission after checking.
  it('places payment confirmation feedback below the label and clears it when checked', async function () {
    const fixture = TestBed.createComponent(SubmitClaimComponent);
    fixture.detectChanges(); await fixture.whenStable();
    const page = fixture.componentInstance; fill(page); page.personallyPaid = false;
    fixture.changeDetectorRef.markForCheck(); fixture.detectChanges(); await fixture.whenStable(); fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    const form = root.querySelector('form')!;
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    const label = root.querySelector('label.confirmation')!;
    const checkbox = root.querySelector<HTMLInputElement>('#claim-paid')!;
    const message = label.nextElementSibling!;
    expect(message.classList.contains('validation-message')).toBe(true);
    expect(message.textContent).toBe('Please confirm that you personally paid the course fee.');
    expect(label.querySelector('.validation-message')).toBeNull();
    expect(checkbox.nextElementSibling!.textContent).toContain('I confirm that I personally paid');
    expect(checkbox.getAttribute('aria-describedby')).toContain(message.id);
    expect(root.ownerDocument.activeElement).toBe(checkbox);
    expect(claims.calls.length).toBe(0);
    checkbox.click(); fixture.detectChanges(); await fixture.whenStable();
    await new Promise(function (resolve) { setTimeout(resolve, 10); });
    fixture.detectChanges();
    expect(root.querySelector('.validation-message')).toBeNull();
    expect(checkbox.getAttribute('aria-describedby')).toBe('paid-error');
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    expect(claims.calls.length).toBe(1);
    fixture.destroy();
  });

  it('submits once and resets the form after confirmed success', function () {
    const page = TestBed.createComponent(SubmitClaimComponent).componentInstance;
    fill(page); page.submit(); page.submit(); page.reset();
    expect(claims.calls.length).toBe(1); expect(claims.calls[0].slice(0, 3)).toEqual([1, 80.5, true]);
    expect(page.applicationId).toBe('1'); expect(page.submitting()).toBe(true);
    claims.response.next({ claimId: 7, claimNumber: 'CLM-000007' }); claims.response.complete();
    expect(page.success()).toContain('Claim CLM-000007'); expect(page.receipt).toBeNull();
    expect(page.applicationId).toBe(''); expect(page.eligibleCourses().length).toBe(0);
  });
  it('resets entered values and validation through the visible Reset button', async function () {
    const fixture = TestBed.createComponent(SubmitClaimComponent); fixture.detectChanges(); await fixture.whenStable();
    const page = fixture.componentInstance; fill(page); page.errors.set({ amount: 'Invalid' });
    fixture.detectChanges(); await fixture.whenStable();
    fixture.nativeElement.querySelector('button.secondary').click(); fixture.detectChanges(); await fixture.whenStable();
    expect(page.applicationId).toBe(''); expect(page.amount).toBe(''); expect(page.personallyPaid).toBe(false);
    expect(page.receipt).toBeNull(); expect(page.certificate).toBeNull(); expect(page.errors()).toEqual({});
    expect(fixture.nativeElement.querySelector('#claim-receipt').value).toBe('');
    expect(fixture.nativeElement.querySelector('#claim-certificate').value).toBe(''); expect(page.eligibleCourses().length).toBe(1);
  });
  it('rejects empty, unsupported and oversized attachments before submission', function () {
    const page = TestBed.createComponent(SubmitClaimComponent).componentInstance;
    const invalid = [new File([], 'empty.pdf', { type: 'application/pdf' }), new File(['x'], 'file.txt', { type: 'text/plain' }), new File([new Uint8Array(10485761)], 'large.pdf', { type: 'application/pdf' })];
    for (const file of invalid) {
      const input = { files: [file], value: 'selected' };
      page.chooseFile('receipt', { target: input } as unknown as Event);
      expect(page.errors()['receipt']).toBeTruthy(); expect(page.receipt).toBeNull(); expect(input.value).toBe('');
    }
  });
  it('preserves inputs on rejection and requires reconciliation after an uncertain result', function () {
    const page = TestBed.createComponent(SubmitClaimComponent).componentInstance;
    fill(page); page.submit(); claims.response.error(new HttpErrorResponse({ status: 0 }));
    expect(page.receipt).not.toBeNull(); expect(page.amount).toBe('80.50'); expect(page.needsRefresh()).toBe(true);
    page.reset(); fill(page); page.submit(); expect(claims.calls.length).toBe(1);
    claims.claimed.push({ applicationId: 1, status: 'SUBMITTED' }); page.loadCourses();
    expect(page.needsRefresh()).toBe(false); expect(page.eligibleCourses().length).toBe(0); expect(page.applicationId).toBe('');
  });
});
