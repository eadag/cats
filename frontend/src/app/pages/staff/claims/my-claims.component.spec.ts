import { TestBed } from '@angular/core/testing';
import { HttpErrorResponse } from '@angular/common/http';
import { of, Subject, throwError } from 'rxjs';
import { MyClaimsComponent } from './my-claims.component';
import { CourseFeeClaimService } from '../../../services/course-fee-claim.service';
import { CourseApplicationService } from '../../../services/course-application.service';
import type { CourseFeeClaim } from '../../../models/course-fee-claim.model';

// 构造跨页的全部状态记录，只用于隔离测试。
// Create all claim states across several pages for isolated tests only.
function fixtures(): CourseFeeClaim[] {
  const records: CourseFeeClaim[] = [];
  for (let id = 1; id <= 14; id++) records.push({ applicationNumber: 'APP-' + String(id).padStart(6, '0'), claimNumber: 'CLM-' + String(id).padStart(6, '0'), claimId: id, applicationId: id, claimAmount: 80, status: id <= 7 ? 'SUBMITTED' : id <= 9 ? 'APPROVED' : id <= 11 ? 'REIMBURSED' : id <= 13 ? 'REJECTED' : 'WITHDRAWN', submittedAt: '2026-01-02T10:00:00', reviewedBy: null, reviewComment: null, reviewedAt: null, reimbursedAt: null, updatedAt: '2026-01-02T10:00:00', version: 3 });
  return records;
}
class ClaimStub {
  response = new Subject<CourseFeeClaim>();
  edits: unknown[][] = []; withdrawals: unknown[][] = []; loads = 0;
  // 返回全部本人记录并记录刷新次数。
  // Return personal records and count refreshes.
  getMyClaims() { this.loads++; return of(fixtures()); }
  // 测试编辑窗口保留原附件。
  // Supply original evidence for the edit dialog.
  getAttachments() { return of([{ attachmentId: 1, attachmentType: 'RECEIPT', fileName: 'original.pdf' }]); }
  // 延迟写入响应以验证重复提交保护。
  // Delay mutation responses to verify duplicate-submission protection.
  updateClaim(...args: unknown[]) { this.edits.push(args); return this.response; }
  // 记录撤回并延迟结果。
  // Record withdrawal and delay its result.
  withdrawClaim(...args: unknown[]) { this.withdrawals.push(args); return this.response; }
}

describe('My Claims', function () {
  let service: ClaimStub;
  beforeEach(function () {
    service = new ClaimStub();
    const applications: { applicationId: number; applicationNumber: string; courseId: number; courseCode: string; courseName: string; courseFee: number }[] = []; for (let id = 1; id <= 14; id++) applications.push({ courseId: 1, courseCode: 'CRS-' + String(1).padStart(6, '0'), applicationNumber: 'APP-' + String(id).padStart(6, '0'), applicationId: id, courseName: 'Course ' + id, courseFee: 100 });
    TestBed.configureTestingModule({ imports: [MyClaimsComponent], providers: [
      { provide: CourseFeeClaimService, useValue: service },
      { provide: CourseApplicationService, useValue: { getMyRecords: function () { return of({ records: applications }); } } }
    ] });
  });
  it('places only submitted claims above and renders history without actions', async function () {
    const fixture = TestBed.createComponent(MyClaimsComponent); fixture.detectChanges(); await fixture.whenStable();
    const page = fixture.componentInstance;
    expect(page.filtered('pending').length).toBe(7); expect(page.filtered('history').length).toBe(7);
    const table: HTMLTableElement = fixture.nativeElement.querySelector('table.history-table');
    expect(table.querySelectorAll('tbody .detail-link').length).toBe(5); expect(table.querySelector('tbody .edit, tbody .withdraw')).toBeNull(); expect(table.querySelector('thead')!.textContent).not.toContain('Actions');
    expect(fixture.nativeElement.querySelectorAll('table:not(.history-table) tbody button').length).toBe(10);
    page.open(page.filtered('history')[0], 'edit'); expect(page.selected()).toBeNull();
  });
  it('paginates each list independently and bounds the last page', async function () {
    const fixture = TestBed.createComponent(MyClaimsComponent); fixture.detectChanges(); await fixture.whenStable();
    fixture.nativeElement.querySelector('nav[aria-label="Pending Claims pagination"] [aria-label="Next page"]').click(); fixture.detectChanges();
    const page = fixture.componentInstance; expect(page.pages.pending()).toBe(2); expect(page.pages.history()).toBe(1);
    expect(page.visible('pending').length).toBe(2); expect(page.visible('history').length).toBe(5);
    page.historyStatus.set('WITHDRAWN'); expect(page.filtered('history').length).toBe(1);
    page.search.history.set('nonexistent'); expect(page.currentPage('history')).toBe(1); expect(page.visible('history').length).toBe(0);
  });
  it('saves an amount once with its version while retaining files not replaced', function () {
    const page = TestBed.createComponent(MyClaimsComponent).componentInstance; const item = page.filtered('pending')[0];
    page.open(item, 'edit'); expect(page.currentFile('receipt')).toBe('original.pdf');
    page.amount = '110'; page.save(); expect(service.edits.length).toBe(0);
    page.amount = '75.50'; page.save(); page.save();
    expect(service.edits).toEqual([[item.claimId, 75.5, 3, null, null]]);
    service.response.next({ ...item, claimAmount: 75.5, version: 4 });
    expect(page.selected()).toBeNull(); expect(page.filtered('pending')[0].claimAmount).toBe(75.5);
  });
  it('withdraws only after confirmation and moves the record into read-only history', function () {
    const page = TestBed.createComponent(MyClaimsComponent).componentInstance; const item = page.filtered('pending')[0];
    page.open(item, 'withdraw'); expect(service.withdrawals.length).toBe(0);
    page.withdraw(); page.withdraw(); expect(service.withdrawals).toEqual([[item.claimId, 3]]);
    service.response.next({ ...item, status: 'WITHDRAWN', version: 4 });
    expect(page.filtered('pending').length).toBe(6); expect(page.filtered('history').length).toBe(8);
    expect(page.success()).toContain('new claim'); expect(page.selected()).toBeNull();
  });
  it('preserves edited input after conflict and reloads before another attempt', function () {
    const page = TestBed.createComponent(MyClaimsComponent).componentInstance; page.open(page.filtered('pending')[0], 'edit');
    page.amount = '60'; page.save(); service.response.error(new HttpErrorResponse({ status: 409 }));
    expect(page.amount).toBe('60'); expect(page.conflict()).toBe(true); page.save(); expect(service.edits.length).toBe(1);
    page.close(); expect(service.loads).toBe(2); expect(page.selected()).toBeNull();
  });
  it('keeps file selection controls English and clears replacements between edits', async function () {
    const fixture = TestBed.createComponent(MyClaimsComponent); fixture.detectChanges(); await fixture.whenStable();
    // 测试 DOM 不实现原生 dialog 方法，仅在测试中模拟打开与关闭。
    // The test DOM lacks native dialog methods; simulate opening and closing only in this test.
    const dialog: HTMLDialogElement = fixture.nativeElement.querySelector('dialog');
    dialog.showModal = function () { dialog.setAttribute('open', ''); };
    dialog.close = function () { dialog.removeAttribute('open'); };
    const page = fixture.componentInstance; page.open(page.filtered('pending')[0], 'edit'); fixture.detectChanges(); await fixture.whenStable();
    expect(fixture.nativeElement.querySelector('#choose-receipt').textContent).toBe('Choose file');
    expect(fixture.nativeElement.querySelector('input[type=file]').hidden).toBe(true);
    page.receipt = new File(['x'], 'receipt.pdf', { type: 'application/pdf' }); page.close(); expect(page.receipt).toBeNull();
  });
  // 请求尚未返回时两个区域仍然可见，页码和筛选暂时禁用。
  // Keep both sections visible while requests are pending and disable pagination and filtering.
  it('keeps both sections visible during loading', async function () {
    const pending = new Subject<CourseFeeClaim[]>();
    vi.spyOn(service, 'getMyClaims').mockReturnValue(pending);
    const fixture = TestBed.createComponent(MyClaimsComponent); fixture.detectChanges(); await fixture.whenStable();
    const element: HTMLElement = fixture.nativeElement;
    expect(element.querySelector('#pending-heading')!.textContent).toContain('Pending Claims');
    expect(element.querySelector('#history-heading')!.textContent).toContain('Claim History');
    expect(element.querySelectorAll('.list-card').length).toBe(2);
    expect(element.querySelector('table tbody')!.textContent).toContain('Loading pending claims');
    for (const button of element.querySelectorAll<HTMLButtonElement>('app-pagination button')) expect(button.disabled).toBe(true);
    pending.next([]); pending.complete(); fixture.detectChanges();
    expect(element.querySelectorAll('.list-card').length).toBe(2);
    expect(element.textContent).toContain('You have no claims awaiting approval.');
    expect(element.textContent).toContain('No claim history yet.');
  });

  // 刷新失败保留区域和表头，但不能展示旧数据按钮或误报空记录。
  // Retain sections and headings after refresh failure without stale action buttons or misleading empty messages.
  it('keeps both sections visible after failure and restores rows after retry', async function () {
    const fixture = TestBed.createComponent(MyClaimsComponent); fixture.detectChanges(); await fixture.whenStable();
    const request = vi.spyOn(service, 'getMyClaims').mockReturnValue(throwError(function () { return new Error('Offline'); }));
    fixture.componentInstance.load(); fixture.detectChanges();
    const element: HTMLElement = fixture.nativeElement;
    expect(element.querySelectorAll('.list-card').length).toBe(2);
    expect(element.querySelector('table tbody')!.textContent).toContain('could not be loaded');
    expect(element.querySelector('table.history-table tbody')!.textContent).toContain('could not be loaded');
    expect(element.querySelectorAll('tbody button').length).toBe(0);
    expect(element.textContent).not.toContain('No claim history yet.');
    request.mockReturnValue(of(fixtures())); fixture.componentInstance.load(); fixture.detectChanges();
    expect(element.querySelectorAll('table:not(.history-table) tbody button').length).toBe(10);
    expect(element.querySelectorAll('table.history-table tbody .detail-link').length).toBe(5);
  });

  // 四种历史状态均可查看，详情弹窗不允许编辑、撤回或上传文件。
  // All historical states support viewing without edit, withdrawal or upload controls.
  it('opens history links in a read-only modal and preserves list filters and pages', async function () {
    const fixture = TestBed.createComponent(MyClaimsComponent); fixture.detectChanges(); await fixture.whenStable();
    const element: HTMLElement = fixture.nativeElement;
    const dialog = element.querySelector('dialog')!;
    dialog.showModal = function () { this.setAttribute('open', ''); };
    dialog.close = function () { this.removeAttribute('open'); };
    const page = fixture.componentInstance;
    element.querySelector<HTMLButtonElement>('.history-table .detail-link')!.click(); fixture.detectChanges();
    expect(dialog.open).toBe(true); expect(dialog.textContent).toContain('Claim Details');
    for (const status of ['APPROVED', 'REIMBURSED', 'REJECTED', 'WITHDRAWN']) {
      page.close();
      const item = page.records().find(function (record) { return record.status === status; })!;
      page.openDetails(item); fixture.detectChanges();
      expect(dialog.textContent).toContain(item.claimNumber); expect(dialog.textContent).toContain(item.applicationNumber);
      expect(dialog.textContent).toContain('original.pdf');
      expect(dialog.querySelector('form, input, textarea')).toBeNull();
      expect(dialog.textContent).not.toContain('Save Changes'); expect(dialog.textContent).not.toContain('Withdraw Claim');
      page.save(); page.withdraw();
    }
    expect(service.edits.length).toBe(0); expect(service.withdrawals.length).toBe(0);
    page.pages.history.set(2); page.search.history.set('Course');
    dialog.dispatchEvent(new Event('cancel', {cancelable: true})); fixture.detectChanges();
    expect(dialog.open).toBe(false); expect(page.selected()).toBeNull();
    expect(page.pages.history()).toBe(2); expect(page.search.history()).toBe('Course');
  });

  // 附件加载失败可重试；关闭后的旧响应不写入其他报销的详情。
  // Retry failed evidence reads and prevent late responses from entering another claim's details.
  it('handles failed and stale attachment reads in history details', function () {
    const page = TestBed.createComponent(MyClaimsComponent).componentInstance;
    const read = vi.spyOn(service, 'getAttachments').mockReturnValue(throwError(function () { return new Error('Offline'); }));
    page.openDetails(page.filtered('history')[0]); expect(page.evidenceError()).toContain('Unable to load');
    const pending = new Subject<ReturnType<ClaimStub['getAttachments']> extends import('rxjs').Observable<infer T> ? T : never>();
    read.mockReturnValue(pending); page.loadEvidence(); page.close();
    read.mockReturnValue(of([])); page.openDetails(page.filtered('history')[1]);
    pending.next([{attachmentId: 88, attachmentType: 'RECEIPT', fileName: 'wrong.pdf'}]);
    expect(page.evidence()).toEqual([]); expect(page.evidenceLoading()).toBe(false);
  });

});
