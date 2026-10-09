import { TestBed } from '@angular/core/testing';
import { HttpErrorResponse } from '@angular/common/http';
import { Observable, of, Subject, throwError } from 'rxjs';
import { ApplicationApprovalsComponent } from './application-approvals.component';
import { ApplicationApprovalService } from '../../../services/application-approval.service';
import type { TeamApplication } from '../../../models/team-application.model';

// 示例仅用于隔离测试，覆盖待审批与多种历史状态。
// Fixtures are isolated test data covering pending requests and multiple historical states.
function record(id: number, status: TeamApplication['status'] = 'APPLIED', decision: TeamApplication['decision'] = null): TeamApplication {
  return { courseId: 1, courseCode: 'CRS-' + String(1).padStart(6, '0'), applicationNumber: 'APP-' + String(id).padStart(6, '0'), employeeId: 1, employeeNumber: 'EMP-' + String(1).padStart(6, '0'), applicationId: id, employeeName: 'Employee ' + id, courseName: 'Java ' + id, domainName: 'TECHNOLOGY',
    categoryName: 'EXTERNAL', providerName: 'Training Provider', startDate: '2030-01-07', endDate: '2030-01-08', startTime: '09:00:00',
    trainingDays: 2, courseFee: 400, status, justification: 'Learn useful skills', dissemination: null,
    submittedAt: '2030-01-03T10:00:00', reviewedAt: decision ? '2030-01-04T10:00:00' : null,
    reviewerName: decision ? 'Alex' : null, reviewComment: decision ? 'Review reason' : null, decision, version: 3,
    canApprove: status === 'APPLIED' || status === 'UPDATED' };
}
class ApprovalStub {
  records = [record(1), record(2, 'UPDATED'), record(3, 'CANCELLED', 'APPROVED'), record(4, 'COMPLETED', 'APPROVED'),
    record(5, 'REJECTED', 'REJECTED'), record(6, 'CANCELLED'), record(7, 'DELETED')];
  response = new Subject<unknown>();
  calls: unknown[][] = []; loads = 0;
  // 每次重新读取使用当前测试数据，记录刷新次数。
  // Return current fixtures on each read and count reloads.
  getRecords(): Observable<TeamApplication[]> { this.loads++; return of(this.records); }
  // 延迟审批响应，验证重复提交及未知结果处理。
  // Delay review responses to test duplicate submission and uncertain outcomes.
  review(...args: unknown[]): Observable<unknown> { this.calls.push(args); return this.response; }
}

describe('Application Approvals', function () {
  let service: ApprovalStub;
  beforeEach(function () {
    service = new ApprovalStub();
    TestBed.configureTestingModule({ imports: [ApplicationApprovalsComponent], providers: [{ provide: ApplicationApprovalService, useValue: service }] });
  });

  // 测试环境未实现原生对话框；只在测试中补齐打开和关闭行为。
  // Supply dialog open/close behavior only in tests because the test DOM lacks native dialog support.
  function rendered() {
    const fixture = TestBed.createComponent(ApplicationApprovalsComponent); fixture.detectChanges();
    const dialog: HTMLDialogElement = fixture.nativeElement.querySelector('dialog');
    dialog.showModal = function () { dialog.setAttribute('open', ''); };
    dialog.close = function () { dialog.removeAttribute('open'); };
    return fixture;
  }

  it('separates pending requests and genuine review history while retaining original decisions', function () {
    const fixture = rendered(); const page = fixture.componentInstance;
    expect(page.filtered('pending').length).toBe(2); expect(page.filtered('history').length).toBe(3);
    page.decisionFilter.set('APPROVED'); expect(page.filtered('history').length).toBe(2);
    page.open(service.records[2]); fixture.detectChanges();
    const dialog: HTMLDialogElement = fixture.nativeElement.querySelector('dialog');
    expect(dialog.textContent).toContain('Approved'); expect(dialog.textContent).toContain('Cancelled');
    expect(dialog.querySelector('textarea')).toBeNull(); expect(dialog.querySelector('.primary')).toBeNull();
    page.review('approve'); expect(service.calls).toEqual([]);
  });

  it('paginates and searches each section independently without horizontal list containers', function () {
    service.records = [];
    for (let id = 1; id <= 13; id++) service.records.push(record(id));
    for (let id = 14; id <= 20; id++) service.records.push(record(id, 'APPROVED', 'APPROVED'));
    const fixture = rendered(); const page = fixture.componentInstance;
    fixture.nativeElement.querySelector('nav[aria-label="Pending Applications pagination"] [aria-label="Page 3"]').click(); fixture.detectChanges();
    expect(page.visible('pending').length).toBe(3); expect(page.currentPage('history')).toBe(1); expect(page.visible('history').length).toBe(5);
    page.search.pending.set('employee 12'); page.resetPage('pending'); expect(page.visible('pending')[0].applicationId).toBe(12);
    page.search.pending.set('java 13'); expect(page.visible('pending')[0].applicationId).toBe(13);
    expect(page.filtered('history').length).toBe(7);
  });

  it('requires a trimmed comment and sends the displayed version exactly once', function () {
    const fixture = rendered(); const page = fixture.componentInstance; page.open(service.records[0]);
    page.comment = '   '; page.review('approve'); expect(service.calls).toEqual([]);
    page.comment = 'a'.repeat(256); page.review('reject'); expect(service.calls).toEqual([]);
    page.comment = '  Relevant to work  '; page.review('approve'); page.review('reject'); page.close();
    expect(service.calls).toEqual([[1, 'approve', 'Relevant to work', 3]]); expect(page.selected()).not.toBeNull();
    const event = new Event('cancel', { cancelable: true }); page.onCancel(event); expect(event.defaultPrevented).toBe(true); expect(page.selected()).not.toBeNull();
    service.records[0] = record(1, 'APPROVED', 'APPROVED'); service.response.next({});
    expect(page.selected()).toBeNull(); expect(page.filtered('pending').length).toBe(1); expect(page.filtered('history').length).toBe(4);
    expect(page.success()).toBe('Application approved.'); expect(service.loads).toBe(2);
  });

  it('allows rejection but prevents approval after the server marks the course as started', function () {
    const fixture = rendered(); const page = fixture.componentInstance;
    service.records[0].canApprove = false; page.open(service.records[0]); fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('dialog .primary').disabled).toBe(true);
    expect(fixture.nativeElement.querySelector('dialog .danger').disabled).toBe(false);
    page.comment = 'Too late'; page.review('approve'); expect(service.calls).toEqual([]);
    page.review('reject'); expect(service.calls).toEqual([[1, 'reject', 'Too late', 3]]);
    service.records[0] = record(1, 'REJECTED', 'REJECTED'); service.response.next({});
    expect(page.success()).toContain('rejected'); expect(page.filtered('history').length).toBe(4);
  });

  it('blocks retry after a stale version and requires reopening the latest record', function () {
    const fixture = rendered(); const page = fixture.componentInstance; page.open(service.records[0]);
    page.comment = 'Relevant'; page.review('approve'); service.response.error(new HttpErrorResponse({ status: 409 }));
    page.review('approve'); expect(service.calls.length).toBe(1); expect(page.needsReload()).toBe(true);
    service.records[0] = { ...service.records[0], justification: 'New employee reason', version: 4 };
    page.reloadLatest(); expect(page.selected()).toBeNull(); expect(service.loads).toBe(2);
    page.open(service.records[0]); expect(page.selected()!.justification).toBe('New employee reason'); expect(page.comment).toBe('');
  });

  it('does not claim success or retry a mutation when the network result is uncertain', function () {
    const fixture = rendered(); const page = fixture.componentInstance; page.open(service.records[0]); page.comment = 'Relevant';
    page.review('approve'); service.response.error(new HttpErrorResponse({ status: 0 })); page.review('approve');
    expect(service.calls.length).toBe(1); expect(page.success()).toBe(''); expect(page.needsReload()).toBe(true);
    page.close(); expect(service.loads).toBe(2);
  });

  it('renders both sections during loading, failure and empty responses and supports retry', function () {
    const pending = new Subject<TeamApplication[]>(); const read = vi.spyOn(service, 'getRecords').mockReturnValue(pending);
    const fixture = rendered(); const page = fixture.componentInstance; const element: HTMLElement = fixture.nativeElement;
    expect(element.querySelectorAll('.list-card').length).toBe(2); expect(element.textContent).toContain('Loading pending applications');
    pending.error(new HttpErrorResponse({ status: 500 })); fixture.detectChanges();
    expect(element.querySelectorAll('.list-card').length).toBe(2); expect(element.querySelectorAll('tbody button').length).toBe(0);
    expect(element.textContent).not.toContain('No approval history yet');
    read.mockReturnValue(of([])); page.load(); fixture.detectChanges();
    expect(element.textContent).toContain('No applications are awaiting your review.'); expect(element.textContent).toContain('No approval history yet.');
  });

  it('shows optional work coverage and keeps all displayed page text English', function () {
    const fixture = rendered(); const page = fixture.componentInstance; page.open(service.records[0]); fixture.detectChanges();
    const dialog: HTMLDialogElement = fixture.nativeElement.querySelector('dialog');
    expect(dialog.textContent).toContain('Not provided'); expect(dialog.textContent).toContain('Justification'); expect(dialog.textContent).toContain('08 Jan 2030');
    expect(fixture.nativeElement.textContent).not.toMatch(/[\u3400-\u9fff]/);
    page.close(); service.records[0].dissemination = 'Emily covers support'; page.open(service.records[0]); fixture.detectChanges();
    expect(dialog.textContent).toContain('Emily covers support');
  });

  it('keeps the successful review message when the following read fails without exposing old actions', function () {
    const fixture = rendered(); const page = fixture.componentInstance; page.open(service.records[0]); page.comment = 'Relevant';
    page.review('approve'); vi.spyOn(service, 'getRecords').mockReturnValue(throwError(function () { return new HttpErrorResponse({ status: 500 }); }));
    service.response.next({}); fixture.detectChanges();
    expect(page.success()).toBe('Application approved.'); expect(page.error()).toContain('Unable to load');
    expect(fixture.nativeElement.querySelectorAll('tbody button').length).toBe(0);
  });
  // 审批列表按课程跨页排序，历史的页码与排序不受影响。
  // Sort review courses across pages without changing history pagination or sort state.
  it('sorts the whole pending queue without touching approval history', function () {
    service.records = [];
    for (let id = 1; id <= 12; id++) service.records.push(record(id));
    const fixture = rendered(); const page = fixture.componentInstance;
    page.pages.pending.set(2); page.pages.history.set(3);
    fixture.nativeElement.querySelector('table th[sortKey="courseName"] button').click(); fixture.detectChanges();
    expect(page.pages.pending()).toBe(1); expect(page.pages.history()).toBe(3);
    expect(page.visible('pending').map(function (r) { return r.courseName; })).toEqual(['Java 1', 'Java 2', 'Java 3', 'Java 4', 'Java 5']);
    expect(page.sorts.history.key()).toBe('reviewedAt'); expect(service.calls.length).toBe(0);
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

  // 待审批列表和详情显示当前余额，零和半天必须保留真实数值。
  // Show current balances in pending rows and details while preserving zero amounts and half days.
  it('shows current allowance in pending columns and review details, not historical snapshots', function () {
    service.records[0] = {...service.records[0], remainingBudget: 0, remainingDays: 0.5};
    const fixture = rendered(); const page = fixture.componentInstance;
    const pending: HTMLTableElement = fixture.nativeElement.querySelector('table[aria-label="Pending Applications"]');
    expect(pending.querySelectorAll('th').length).toBe(9);
    expect(pending.querySelector('th[aria-sort=ascending]')?.textContent).toContain('Submitted On');
    expect(pending.querySelectorAll('thead svg path').length).toBe(1);
    expect(pending.querySelector('thead')!.textContent).toContain('Remaining Budget (SGD)');
    expect(pending.querySelector('thead')!.textContent).toContain('Remaining Training Days');
    expect(pending.querySelector('tbody tr')!.textContent).toContain('$0.00');
    expect(pending.querySelector('tbody tr')!.textContent).toContain('0.5');
    page.open(service.records[0]); fixture.detectChanges();
    const balance: HTMLElement = fixture.nativeElement.querySelector('.current-allowance');
    expect(balance.textContent).toContain('SGD0.00'); expect(balance.textContent).toContain('0.5 days');
    expect(balance.textContent).toContain('including this application');
    page.close(); page.open(service.records[2]); fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.current-allowance')).toBeNull();
    expect(fixture.nativeElement.querySelector('table[aria-label="Approval History"] thead').textContent).not.toContain('Remaining');
  });

  // 余额未知时不能伪装成零，也不会改变已有审批权限。
  // Never represent missing balances as zero or change existing review permissions.
  it('shows unavailable balances honestly without inventing zero or blocking valid reviews', function () {
    const fixture = rendered(); const page = fixture.componentInstance;
    const cells = fixture.nativeElement.querySelectorAll('table[aria-label="Pending Applications"] tbody tr:first-child .balance-value');
    expect(cells[0].textContent.trim()).toBe('—'); expect(cells[1].textContent.trim()).toBe('—');
    page.open(service.records[0]); fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.current-allowance').textContent).toContain('Not available');
    expect(fixture.nativeElement.querySelector('dialog .primary').disabled).toBe(false);
  });

  // 剩余预算和天数按数值排序，点击刷新后读取新的当前余额。
  // Sort remaining budget and days numerically, and fetch new balances when Refresh is clicked.
  it('sorts both remaining balance columns and reloads current values', function () {
    service.records[0] = {...service.records[0], remainingBudget: 900, remainingDays: 0.5};
    service.records[1] = {...service.records[1], remainingBudget: 100, remainingDays: 5};
    const fixture = rendered(); const page = fixture.componentInstance;
    fixture.nativeElement.querySelector('th[sortKey="remainingBudget"] button').click(); fixture.detectChanges();
    expect(page.visible('pending')[0].applicationId).toBe(2);
    fixture.nativeElement.querySelector('th[sortKey="remainingDays"] button').click(); fixture.detectChanges();
    expect(page.visible('pending')[0].applicationId).toBe(1);
    service.records[0] = {...service.records[0], remainingBudget: 500, remainingDays: 1.5};
    fixture.nativeElement.querySelector('.page-heading button').click(); fixture.detectChanges();
    expect(page.records()[0].remainingBudget).toBe(500); expect(service.loads).toBe(2);
    expect(service.calls.length).toBe(0);
  });

  // 同名员工不能合并，重复申请不能叠加余额；切换分组不影响历史或原列表页码。
  // Keep same-name employees separate, avoid double-counting allowance and preserve history and flat paging.
  it('groups by employee ID and toggles back without losing flat-list state', function () {
    service.records = [];
    for (let id = 1; id <= 7; id++) service.records.push({ ...record(id), employeeName: 'Same Name', remainingBudget: 500, remainingDays: 2.5 });
    service.records.push({ ...record(8), employeeId: 2, employeeNumber: 'EMP-000002', employeeName: 'Same Name', remainingBudget: 0, remainingDays: 0 });
    service.records.push(record(9, 'APPROVED', 'APPROVED'));
    const fixture = rendered(); const page = fixture.componentInstance;
    page.pages.pending.set(2); page.sorts.pending.select('courseName');
    const button: HTMLButtonElement = fixture.nativeElement.querySelector('.group-toggle'); button.click(); fixture.detectChanges();
    expect(button.getAttribute('aria-pressed')).toBe('true');
    expect(page.employeeGroups.length).toBe(2);
    expect(page.employeeGroups[0].remainingBudget).toBe(500);
    expect(page.employeeGroups[0].remainingDays).toBe(2.5);
    expect(page.employeeGroups[1].remainingBudget).toBe(0);
    expect(fixture.nativeElement.querySelectorAll('.employee-row').length).toBe(2);
    expect(fixture.nativeElement.querySelector('table[aria-label="Approval History"]')).not.toBeNull();
    button.click(); fixture.detectChanges();
    expect(button.getAttribute('aria-pressed')).toBe('false');
    expect(fixture.nativeElement.querySelector('.employee-groups')).toBeNull();
    expect(page.currentPage('pending')).toBe(2); expect(page.sorts.pending.key()).toBe('courseName');
    expect(service.calls).toEqual([]);
  });

  // 内外列表分别分页，展开只包含指定员工的待审批申请，姓名搜索和课程搜索都可找到员工。
  // Paginate both levels separately and expand only the employee's pending requests, with employee/course search.
  it('paginates employee groups and all pending applications for one employee', function () {
    service.records = [];
    for (let id = 1; id <= 7; id++) service.records.push({ ...record(id), employeeName: 'Employee One' });
    for (let employeeId = 2; employeeId <= 7; employeeId++) service.records.push({ ...record(10 + employeeId), employeeId, employeeNumber: 'EMP-' + String(employeeId).padStart(6, '0'), employeeName: 'Employee ' + employeeId });
    service.records.push(record(99, 'COMPLETED', 'APPROVED'), record(100, 'DELETED'));
    const fixture = rendered(); const page = fixture.componentInstance; page.toggleGrouping(); fixture.detectChanges();
    expect(page.visibleEmployees.length).toBe(5);
    fixture.nativeElement.querySelector('nav[aria-label="Pending employees pagination"] [aria-label="Next page"]').click(); fixture.detectChanges();
    expect(page.visibleEmployees.length).toBe(2);
    page.changeEmployeePage(1); fixture.detectChanges();
    fixture.nativeElement.querySelector('button[aria-label="Expand pending applications for Employee One"]').click(); fixture.detectChanges();
    expect(page.pendingForEmployee(1).map(function (row) { return row.applicationId; })).toEqual([1,2,3,4,5,6,7]);
    expect(fixture.nativeElement.querySelectorAll('.employee-applications tbody tr').length).toBe(5);
    fixture.nativeElement.querySelector('nav[aria-label="Applications for EMP-000001 pagination"] [aria-label="Next page"]').click(); fixture.detectChanges();
    expect(page.currentEmployeePage).toBe(1);
    expect(fixture.nativeElement.querySelectorAll('.employee-applications tbody tr').length).toBe(2);
    fixture.nativeElement.querySelector('.employee-applications th[sortKey="applicationId"] button').click(); fixture.detectChanges();
    expect(page.currentEmployeeApplicationPage(1)).toBe(1);
    expect(page.visibleEmployeeApplications(1)[0].applicationId).toBe(7);
    fixture.nativeElement.querySelector('.employee-applications .course-details-link').click(); fixture.detectChanges();
    expect(page.selected()!.applicationId).toBe(7); expect(page.selected()!.employeeId).toBe(1);
    expect(fixture.nativeElement.querySelector('dialog textarea')).not.toBeNull(); page.close();
    page.search.pending.set('Java 1'); page.resetPage('pending'); fixture.detectChanges();
    expect(page.pendingForEmployee(1).length).toBe(7);
    page.toggleEmployee(1); fixture.detectChanges(); expect(fixture.nativeElement.querySelector('.employee-applications')).toBeNull();
    expect(service.calls).toEqual([]);
  });

  // 审批成功后重新分组，处理完最后一条申请的员工自动消失，版本冲突继续沿用原校验。
  // Regroup after review, remove employees with no pending requests and retain existing version-conflict handling.
  it('refreshes grouped allowance and removes a fully reviewed employee', function () {
    service.records = [{ ...record(1), employeeName: 'Employee One', remainingBudget: 200, remainingDays: 1 }];
    const fixture = rendered(); const page = fixture.componentInstance;
    page.toggleGrouping(); page.toggleEmployee(1); fixture.detectChanges();
    fixture.nativeElement.querySelector('.employee-applications .course-details-link').click();
    page.comment = 'Approved for development'; page.review('approve');
    expect(service.calls).toEqual([[1, 'approve', 'Approved for development', 3]]);
    service.records = [record(1, 'APPROVED', 'APPROVED')]; service.response.next({}); fixture.detectChanges();
    expect(page.groupByEmployee()).toBe(true); expect(page.employeeGroups.length).toBe(0);
    expect(page.expandedEmployeeIds().size).toBe(0); expect(page.currentEmployeePage).toBe(1);
    expect(fixture.nativeElement.querySelector('.employee-groups').textContent).toContain('No applications are awaiting your review.');
    expect(page.filtered('history').length).toBe(1);
  });

  // 分组表按数值排序余额，缺失保持未知；搜索无结果和刷新失败不能显示旧申请。
  // Sort grouped balances numerically, retain unknown values and hide stale applications after empty search or failure.
  it('sorts grouped employees and handles missing balances and failed refreshes', function () {
    service.records = [{ ...record(1), remainingBudget: 900 }, { ...record(2), employeeId: 2, remainingBudget: 100 }, { ...record(3), employeeId: 3, remainingBudget: null }];
    const fixture = rendered(); const page = fixture.componentInstance; page.toggleGrouping(); fixture.detectChanges();
    fixture.nativeElement.querySelector('.employee-groups th[sortKey="remainingBudget"] button').click(); fixture.detectChanges();
    expect(page.visibleEmployees.map(function (row) { return row.employeeId; })).toEqual([2,1,3]);
    expect(fixture.nativeElement.querySelectorAll('.employee-row')[2].textContent).toContain('—');
    page.search.pending.set('No matches'); page.resetPage('pending'); fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.employee-groups').textContent).toContain('No employees match your search.');
    page.search.pending.set(''); page.resetPage('pending'); page.toggleEmployee(1);
    vi.spyOn(service, 'getRecords').mockReturnValue(throwError(function () { return new HttpErrorResponse({status:500}); }));
    page.load(); fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.employee-row')).toBeNull();
    expect(fixture.nativeElement.querySelector('.employee-applications')).toBeNull();
    expect(fixture.nativeElement.querySelector('.employee-groups').textContent).toContain('Records could not be loaded');
  });

  // 同时展开多个员工后，各自翻页和排序互不影响，收起一个也不会关闭另一个。
  // Multiple employee groups keep independent paging and sorting, and collapsing one leaves others open.
  it('supports multiple expanded groups with independent inner tables', function () {
    service.records = [];
    for (let id = 1; id <= 7; id++) service.records.push({ ...record(id), employeeName: 'First Employee' });
    for (let id = 11; id <= 17; id++) service.records.push({ ...record(id), employeeId: 2, employeeNumber: 'EMP-000002', employeeName: 'Second Employee' });
    const fixture = rendered(); const page = fixture.componentInstance;
    page.toggleGrouping(); fixture.detectChanges();
    fixture.nativeElement.querySelector('button[aria-label="Expand pending applications for First Employee"]').click();
    fixture.nativeElement.querySelector('button[aria-label="Expand pending applications for Second Employee"]').click(); fixture.detectChanges();
    expect(fixture.nativeElement.querySelectorAll('.employee-applications').length).toBe(2);
    expect(fixture.nativeElement.querySelector('.employee-details-heading')).toBeNull();
    expect(fixture.nativeElement.querySelector('.pending-filters').firstElementChild.classList.contains('group-toggle')).toBe(true);
    fixture.nativeElement.querySelector('nav[aria-label="Applications for EMP-000001 pagination"] [aria-label="Next page"]').click(); fixture.detectChanges();
    expect(page.currentEmployeeApplicationPage(1)).toBe(2);
    expect(page.currentEmployeeApplicationPage(2)).toBe(1);
    fixture.nativeElement.querySelector('table[aria-label="Applications for EMP-000002"] th[sortKey="applicationId"] button').click(); fixture.detectChanges();
    expect(page.visibleEmployeeApplications(1)[0].applicationId).toBe(6);
    expect(page.visibleEmployeeApplications(2)[0].applicationId).toBe(17);
    page.changeEmployeePage(2); page.changeEmployeePage(1); fixture.detectChanges();
    expect(page.expandedEmployeeIds().size).toBe(2);
    fixture.nativeElement.querySelector('button[aria-label="Collapse pending applications for First Employee"]').click(); fixture.detectChanges();
    expect(fixture.nativeElement.querySelectorAll('.employee-applications').length).toBe(1);
    expect(page.expandedEmployeeIds().has(2)).toBe(true);
    page.load(); fixture.detectChanges(); expect(page.expandedEmployeeIds().has(2)).toBe(true);
  });

});
