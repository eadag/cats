import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ManagerReportService, type ManagerReportData } from './manager-report.service';

describe('Manager report scope', function () {
  let http: HttpTestingController;
  let service: ManagerReportService;
  // HTTP 替身确认没有调用全公司接口。
  // Verify through HTTP doubles that no company-wide endpoint is called.
  beforeEach(function () {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    http = TestBed.inject(HttpTestingController); service = TestBed.inject(ManagerReportService);
  });
  afterEach(function () { http.verify(); });
  it('joins scoped records by IDs and retains employees without any courses', function () {
    let result: ManagerReportData | undefined;
    service.load().subscribe(function (data) { result = data; });
    http.expectOne('/api/team-training').flush({ year: 2026, members: [{ employeeId: 1 }, { employeeId: 2 }] });
    http.expectOne('/api/course-applications/team/records').flush([{ applicationId: 10, employeeId: 1 }]);
    http.expectOne('/api/course-fee-claims/team').flush([{ claimId: 50, applicationId: 10 }]);
    expect(result!.team.members.length).toBe(2);
    expect(result!.claims[0].application.employeeId).toBe(1);
  });
  it('fails closed if reporting membership changes between requests', function () {
    let error: Error | undefined;
    service.load().subscribe({ error: function (value) { error = value; } });
    http.expectOne('/api/team-training').flush({ year: 2026, members: [{ employeeId: 1 }] });
    http.expectOne('/api/course-applications/team/records').flush([{ applicationId: 10, employeeId: 9 }]);
    http.expectOne('/api/course-fee-claims/team').flush([]);
    expect(error!.message).toContain('membership changed');
  });
  it('reports missing claim associations instead of silently losing financial rows', function () {
    let error: Error | undefined;
    service.load().subscribe({ error: function (value) { error = value; } });
    http.expectOne('/api/team-training').flush({ year: 2026, members: [] });
    http.expectOne('/api/course-applications/team/records').flush([]);
    http.expectOne('/api/course-fee-claims/team').flush([{ claimId: 50, applicationId: 10 }]);
    expect(error!.message).toContain('records changed');
  });
});
