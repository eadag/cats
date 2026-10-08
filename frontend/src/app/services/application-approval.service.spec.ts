import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ApplicationApprovalService } from './application-approval.service';
import type { TeamApplication } from '../models/team-application.model';

describe('Application approval allowance display', function () {
  let service: ApplicationApprovalService;
  let http: HttpTestingController;
  // 使用 HTTP 替身确认只调用已存在的只读接口。
  // Use the HTTP test backend to verify that only existing read endpoints are requested.
  beforeEach(function () {
    TestBed.configureTestingModule({providers: [provideHttpClient(), provideHttpClientTesting()]});
    service = TestBed.inject(ApplicationApprovalService);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(function () { http.verify(); });

  // 按 ID 而非同名员工匹配；同一人的多条申请显示同一当前余额，不再次扣除费用。
  // Match IDs rather than employee names; all applications for one employee share the current balance without another deduction.
  it('joins by employee ID and preserves zero, fractional days and missing balances', function () {
    let result: TeamApplication[] = [];
    service.getRecords().subscribe(function (records) { result = records; });
    http.expectOne('/api/course-applications/team/records').flush([
      {applicationId: 1, employeeId: 10, courseFee: 400}, {applicationId: 2, employeeId: 20, courseFee: 100},
      {applicationId: 3, employeeId: 10, courseFee: 50}, {applicationId: 4, employeeId: 30},
      {applicationId: 5, employeeId: 40}
    ]);
    http.expectOne('/api/team-training').flush({year: 2026, members: [
      {employeeId: 20, fullName: 'Alex', remainingBudget: 0, remainingDays: 0},
      {employeeId: 10, fullName: 'Alex', remainingBudget: 600, remainingDays: 2.5},
      {employeeId: 30, fullName: 'Sam', remainingBudget: null, remainingDays: null}
    ]});
    expect(result.map(function (record) {return [record.remainingBudget, record.remainingDays];})).toEqual([
      [600, 2.5], [0, 0], [600, 2.5], [null, null], [null, null]
    ]);
    expect(result[0].courseFee).toBe(400);
  });

  // 余额接口失败时整体提供重试，不展示旧余额或伪造零值。
  // If balance loading fails, surface a retryable error instead of displaying stale or fabricated zero balances.
  it('surfaces a balance request failure instead of returning misleading records', function () {
    let failed = false; let emitted = false;
    service.getRecords().subscribe({next: function () { emitted = true; }, error: function () { failed = true; }});
    http.expectOne('/api/course-applications/team/records').flush([{applicationId: 1, employeeId: 10}]);
    http.expectOne('/api/team-training').flush({}, {status: 500, statusText: 'Server error'});
    expect(failed).toBe(true); expect(emitted).toBe(false);
  });
});
