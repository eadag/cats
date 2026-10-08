import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { PendingTasksService, PendingTaskCounts } from './pending-tasks.service';
import { ApplicationApprovalService } from './application-approval.service';
import { ClaimApprovalService } from './claim-approval.service';
import { CourseApplicationService } from './course-application.service';
import { AdminManagementService } from './admin-management.service';

describe('Pending task counts', function () {
  let service: PendingTasksService;
  let http: HttpTestingController;
  beforeEach(function () {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(PendingTasksService);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(function () { http.verify(); });

  // 员工只计算后端允许完成的课程，不把待审批或已完成记录当作待办。
  // Count only server-approved completion eligibility, excluding pending and completed applications.
  it('uses server completion eligibility for staff without requesting team or admin data', function () {
    let result: PendingTaskCounts = {};
    service.load('STAFF').subscribe(function (value) { result = value; });
    http.expectOne('/api/course-applications/me/records').flush({ records: [
      { status: 'APPROVED', canComplete: true }, { status: 'APPROVED', canComplete: true },
      { status: 'APPROVED', canComplete: false }, { status: 'COMPLETED', canComplete: false },
      { status: 'APPLIED', canComplete: false }
    ] });
    expect(result).toEqual({ '/staff/applications': 2 });
  });

  // 待审批包括两个申请状态及一个报销状态，忽略各类历史记录。
  // Count both pending application states and submitted claims while excluding history.
  it('counts manager application and claim queues independently', function () {
    let result: PendingTaskCounts = {};
    service.load('MANAGER').subscribe(function (value) { result = value; });
    http.expectOne('/api/course-applications/team/records').flush([
      { status: 'APPLIED' }, { status: 'UPDATED' }, { status: 'APPROVED' },
      { status: 'COMPLETED' }, { status: 'REJECTED' }, { status: 'CANCELLED' }, { status: 'DELETED' }
    ]);
    http.expectOne('/api/course-fee-claims/team').flush([
      { status: 'SUBMITTED' }, { status: 'APPROVED' }, { status: 'REIMBURSED' }, { status: 'WITHDRAWN' }, { status: 'REJECTED' }
    ]);
    expect(result).toEqual({ '/staff/manager/application-approvals': 2, '/staff/manager/claim-approvals': 1 });
  });

  // 管理员只计算待登记付款项，不包含待经理审批或已付款记录。
  // Count only Admin payments awaiting registration, excluding manager review and paid records.
  it('counts approved unpaid claims for admin', function () {
    let result: PendingTaskCounts = {};
    service.load('ADMIN').subscribe(function (value) { result = value; });
    http.expectOne('/api/course-fee-claims').flush([
      { status: 'APPROVED' }, { status: 'APPROVED' }, { status: 'SUBMITTED' }, { status: 'REIMBURSED' }
    ]);
    expect(result).toEqual({ '/admin/claims': 2 });
  });

  // 失败的数字标为未知，其余接口仍正常计数；下一次刷新可以恢复。
  // Mark failed counts as unknown without suppressing other counts, and recover on the next refresh.
  it('does not disguise a failed read as zero and recovers later', function () {
    let result: PendingTaskCounts = {};
    service.load('MANAGER').subscribe(function (value) { result = value; });
    http.expectOne('/api/course-applications/team/records').flush({}, { status: 500, statusText: 'Failed' });
    http.expectOne('/api/course-fee-claims/team').flush([{ status: 'SUBMITTED' }]);
    expect(result).toEqual({ '/staff/manager/application-approvals': null, '/staff/manager/claim-approvals': 1 });
    service.load('STAFF').subscribe(function (value) { result = value; });
    http.expectOne('/api/course-applications/me/records').flush({ records: [] });
    expect(result).toEqual({ '/staff/applications': 0 });
  });

  // 验证实际业务服务成功写入才通知刷新，失败时不能假装已减少待办。
  // Verify that actual business services notify only after successful writes, never after failures.
  it('refreshes after completion, reviews and payment but not rejected writes', function () {
    let notifications = 0;
    service.changes.subscribe(function () { notifications++; });
    TestBed.inject(CourseApplicationService).completeApplication(1, 'Useful training', 4, 3).subscribe();
    expect(notifications).toBe(0);
    http.expectOne('/api/course-applications/1/complete').flush({ applicationId: 1 });
    TestBed.inject(ApplicationApprovalService).review(2, 'approve', 'Approved', 0).subscribe();
    http.expectOne('/api/course-applications/2/approve').flush({});
    TestBed.inject(ClaimApprovalService).review(3, 'reject', 'Missing evidence', 0).subscribe();
    http.expectOne('/api/course-fee-claims/3/reject').flush({});
    TestBed.inject(AdminManagementService).action('/course-fee-claims/4/reimburse', {}).subscribe();
    http.expectOne('/api/course-fee-claims/4/reimburse').flush({});
    expect(notifications).toBe(4);
    TestBed.inject(ApplicationApprovalService).review(5, 'reject', 'Not relevant', 0)
      .subscribe({ error: function () {} });
    http.expectOne('/api/course-applications/5/reject').flush({}, { status: 409, statusText: 'Conflict' });
    expect(notifications).toBe(4);
  });
});
