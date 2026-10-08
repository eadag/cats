import { TestBed } from '@angular/core/testing';
import { HttpErrorResponse } from '@angular/common/http';
import { Observable, of, Subject, throwError } from 'rxjs';
import { ClaimApprovalsComponent } from './claim-approvals.component';
import { ClaimApprovalService } from '../../../services/claim-approval.service';
import type { TeamClaim } from '../../../models/team-claim.model';
import type { ClaimAttachment, CourseFeeClaim } from '../../../models/course-fee-claim.model';

// 样例仅用于测试，不写入真实数据库。
// Fixtures are test-only and never enter the real database.
function record(id: number, status: TeamClaim['status'] = 'SUBMITTED'): TeamClaim {
  return { applicationNumber: 'APP-' + String(id).padStart(6, '0'), claimNumber: 'CLM-' + String(id).padStart(6, '0'), claimId: id, applicationId: id, claimAmount: 350, status, submittedAt: '2030-01-09T10:00:00', version: 3,
    reviewedBy: status === 'SUBMITTED' ? null : 99, reviewedAt: status === 'SUBMITTED' ? null : '2030-01-10T10:00:00',
    reviewComment: 'Checked', reimbursedAt: status === 'REIMBURSED' ? '2030-01-11T10:00:00' : null, updatedAt: '2030-01-09T10:00:00',
    decision: status === 'APPROVED' || status === 'REIMBURSED' ? 'APPROVED' : status === 'REJECTED' ? 'REJECTED' : null,
    application: { courseId: 1, courseCode: 'CRS-' + String(1).padStart(6, '0'), applicationNumber: 'APP-' + String(id).padStart(6, '0'), employeeId: 1, employeeNumber: 'EMP-' + String(1).padStart(6, '0'), applicationId: id, employeeName: 'Employee ' + id, courseName: 'Java ' + id, domainName: 'TECHNOLOGY', categoryName: 'EXTERNAL',
      providerName: 'Provider', startDate: '2030-01-07', endDate: '2030-01-08', startTime: '09:00:00', trainingDays: 2, courseFee: 400,
      status: 'COMPLETED', justification: 'Learn', dissemination: null, submittedAt: '2030-01-03T10:00:00', reviewedAt: '2030-01-04T10:00:00',
      reviewerName: 'Manager', reviewComment: 'Relevant', decision: 'APPROVED', version: 5, canApprove: false } };
}
const evidence: ClaimAttachment[] = [
  { attachmentId: 1, claimId: 1, attachmentType: 'RECEIPT', fileName: 'receipt.pdf', mimeType: 'application/pdf', uploadedAt: '2030-01-09T10:00:00' },
  { attachmentId: 2, claimId: 1, attachmentType: 'COMPLETION_CERTIFICATE', fileName: 'certificate.pdf', mimeType: 'application/pdf', uploadedAt: '2030-01-09T10:00:00' }
];
class ClaimStub {
  records = [record(1), record(2), record(3, 'APPROVED'), record(4, 'REIMBURSED'), record(5, 'REJECTED'), record(6, 'WITHDRAWN')];
  response = new Subject<CourseFeeClaim>(); calls: unknown[][] = []; loads = 0;
  // 返回可更新的测试记录并记录刷新次数。
  // Return mutable test records and count reloads.
  getRecords(): Observable<TeamClaim[]> { this.loads++; return of(this.records); }
  // 获取当前记录的版本及测试凭证。
  // Return the current record's version and test evidence.
  getEvidence(id: number): Observable<{ claim: CourseFeeClaim; attachments: ClaimAttachment[] }> {
    const item = this.records.find(function (row) { return row.claimId === id; })!;
    return of({ claim: item, attachments: evidence });
  }
  // 延迟审批结果以测试重复提交和冲突。
  // Delay review results to test repeated submissions and conflicts.
  review(...args: unknown[]): Observable<CourseFeeClaim> { this.calls.push(args); return this.response; }
  // 下载测试只返回文件数据，不访问真实存储。
  // Return test file content without touching real storage.
  download(): Observable<Blob> { return of(new Blob(['%PDF-test'], { type: 'application/pdf' })); }
}

describe('Claim Approvals', function () {
  let service: ClaimStub;
  beforeEach(function () { service = new ClaimStub(); TestBed.configureTestingModule({ imports: [ClaimApprovalsComponent], providers: [{ provide: ClaimApprovalService, useValue: service }] }); });
  // 测试 DOM 不支持原生模态方法，仅在测试中模拟。
  // Simulate native modal methods only in the test DOM.
  function rendered() {
    const fixture = TestBed.createComponent(ClaimApprovalsComponent); fixture.detectChanges();
    const dialog: HTMLDialogElement = fixture.nativeElement.querySelector('dialog');
    dialog.showModal = function () { dialog.setAttribute('open', ''); }; dialog.close = function () { dialog.removeAttribute('open'); };
    return fixture;
  }
  it('separates submitted claims and read-only decisions without treating withdrawals as reviews', function () {
    const fixture = rendered(); const page = fixture.componentInstance;
    expect(page.filtered('pending').length).toBe(2); expect(page.filtered('history').length).toBe(3);
    page.decisionFilter.set('APPROVED'); expect(page.filtered('history').length).toBe(2);
    page.open(service.records[3]); fixture.detectChanges();
    const dialog: HTMLDialogElement = fixture.nativeElement.querySelector('dialog');
    expect(dialog.textContent).toContain('Approved'); expect(dialog.textContent).toContain('Reimbursed');
    expect(dialog.querySelector('textarea')).toBeNull(); expect(dialog.querySelector('.primary')).toBeNull();
    page.review('approve'); expect(service.calls).toEqual([]);
    expect(fixture.nativeElement.textContent).not.toMatch(/[\u3400-\u9fff]/);
  });
  it('paginates and searches each list independently', function () {
    service.records = []; for (let id = 1; id <= 12; id++) service.records.push(record(id));
    for (let id = 13; id <= 19; id++) service.records.push(record(id, 'APPROVED'));
    const fixture = rendered(); const page = fixture.componentInstance;
    fixture.nativeElement.querySelector('nav[aria-label="Pending Claims pagination"] [aria-label="Page 3"]').click(); fixture.detectChanges();
    expect(page.visible('pending').length).toBe(2); expect(page.visible('history').length).toBe(5);
    page.search.pending.set('employee 12'); page.resetPage('pending'); expect(page.visible('pending')[0].claimId).toBe(12);
    page.search.pending.set('java 11'); expect(page.visible('pending')[0].claimId).toBe(11); expect(page.currentPage('history')).toBe(1);
  });
  it('requires a comment and sends the shown version once before moving the claim to history', function () {
    const fixture = rendered(); const page = fixture.componentInstance; page.open(service.records[0]);
    page.comment = ' '; page.review('approve'); page.comment = 'x'.repeat(256); page.review('reject'); expect(service.calls).toEqual([]);
    page.comment = ' Checked '; page.review('approve'); page.review('reject'); page.close();
    expect(service.calls).toEqual([[1, 'approve', 'Checked', 3]]); expect(page.selected()).not.toBeNull();
    service.records[0] = record(1, 'APPROVED'); service.response.next(service.records[0]);
    expect(page.selected()).toBeNull(); expect(page.filtered('pending').length).toBe(1); expect(page.filtered('history').length).toBe(4);
    expect(page.success()).toContain('administrator');
  });
  it('requires current evidence to load and allows rejection when required files are missing', function () {
    const pending = new Subject<{ claim: CourseFeeClaim; attachments: ClaimAttachment[] }>(); vi.spyOn(service, 'getEvidence').mockReturnValue(pending);
    const fixture = rendered(); const page = fixture.componentInstance; page.open(service.records[0]); page.comment = 'Missing certificate';
    page.review('reject'); expect(service.calls).toEqual([]);
    pending.next({ claim: service.records[0], attachments: [evidence[0]] }); fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('dialog .primary').disabled).toBe(true);
    page.review('approve'); expect(service.calls).toEqual([]); page.review('reject'); expect(service.calls.length).toBe(1);
  });
  it('requires reloading when evidence belongs to a newer version', function () {
    vi.spyOn(service, 'getEvidence').mockReturnValue(of({ claim: { ...service.records[0], version: 4 }, attachments: evidence }));
    const fixture = rendered(); const page = fixture.componentInstance; page.open(service.records[0]); page.comment = 'Checked'; page.review('approve');
    expect(service.calls).toEqual([]); expect(page.needsReload()).toBe(true); expect(page.attachments()).toEqual([]);
    page.close(); expect(service.loads).toBe(2);
  });
  it('cancels old evidence requests when another claim is opened', function () {
    const stale = new Subject<{ claim: CourseFeeClaim; attachments: ClaimAttachment[] }>(); const read = vi.spyOn(service, 'getEvidence').mockReturnValue(stale);
    const fixture = rendered(); const page = fixture.componentInstance; page.open(service.records[0]); page.close();
    read.mockReturnValue(of({ claim: service.records[1], attachments: [] })); page.open(service.records[1]);
    stale.next({ claim: service.records[0], attachments: evidence }); expect(page.attachments()).toEqual([]); expect(page.selected()!.claimId).toBe(2);
  });
  it('blocks repeated approval after conflicts and unknown network results', function () {
    const fixture = rendered(); const page = fixture.componentInstance; page.open(service.records[0]); page.comment = 'Checked'; page.review('approve');
    service.response.error(new HttpErrorResponse({ status: 409 })); page.review('approve');
    expect(service.calls.length).toBe(1); expect(page.needsReload()).toBe(true); page.reloadLatest(); expect(service.loads).toBe(2);
    service.response = new Subject<CourseFeeClaim>(); page.open(service.records[0]); page.comment = 'Checked'; page.review('reject');
    service.response.error(new HttpErrorResponse({ status: 0 })); page.review('reject'); expect(service.calls.length).toBe(2); expect(page.success()).toBe('');
  });
  it('shows both lists on failure, retries safely and downloads authorized files as attachments', function () {
    const read = vi.spyOn(service, 'getRecords').mockReturnValue(throwError(function () { return new HttpErrorResponse({ status: 500 }); }));
    const fixture = rendered(); const page = fixture.componentInstance;
    expect(fixture.nativeElement.querySelectorAll('.list-card').length).toBe(2); expect(fixture.nativeElement.querySelectorAll('tbody button').length).toBe(0);
    read.mockReturnValue(of(service.records)); page.load(); page.open(service.records[0]);
    const download = vi.spyOn(service, 'download').mockReturnValue(throwError(function () { return new HttpErrorResponse({ status: 403 }); }));
    page.download(evidence[0]); expect(page.downloadError()).toContain('Unable to download');
    download.mockReturnValue(of(new Blob(['test'])));
    const create = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:test-evidence');
    const revoke = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(function () {});
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) { expect(this.download).toBe('receipt.pdf'); });
    page.download(evidence[0]); expect(create).toHaveBeenCalled(); expect(click).toHaveBeenCalled();
    fixture.destroy(); expect(revoke).toHaveBeenCalledWith('blob:test-evidence');
    create.mockRestore(); revoke.mockRestore(); click.mockRestore();
  });
  // 点击课程名称打开对应审批窗口，历史记录只读且浏览不会提交审批。
  // Open the selected review from its course name; history stays read-only and browsing submits no decision.
  it('opens pending and historical records from course names without a separate action column', function () {
    const fixture = rendered(); const page = fixture.componentInstance;
    const tables: NodeListOf<HTMLTableElement> = fixture.nativeElement.querySelectorAll('table');
    for (const table of tables) expect(table.querySelector('thead')!.textContent).not.toContain('Action');
    const pending = page.visible('pending')[0];
    tables[0].querySelector<HTMLButtonElement>('tbody .course-details-link')!.click(); fixture.detectChanges();
    expect(page.selected()).toEqual(pending);
    const dialog: HTMLDialogElement = fixture.nativeElement.querySelector('dialog');
    expect(dialog.hasAttribute('open')).toBe(true);
    expect(dialog.textContent).toContain('Approve'); expect(dialog.textContent).toContain('Reject');
    page.close(); fixture.detectChanges();
    const history = page.visible('history')[0];
    tables[1].querySelector<HTMLButtonElement>('tbody .course-details-link')!.click(); fixture.detectChanges();
    expect(page.selected()).toEqual(history);
    expect(dialog.querySelector('textarea')).toBeNull();
    expect(dialog.querySelector('.primary')).toBeNull(); expect(service.calls).toEqual([]);
  });

});
