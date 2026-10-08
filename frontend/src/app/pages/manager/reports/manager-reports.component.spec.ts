import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { ManagerReportsComponent } from './manager-reports.component';
import { ManagerReportService, type ManagerReportData } from '../../../services/manager-report.service';
import type { TeamApplication } from '../../../models/team-application.model';

// 覆盖多页、空余额、零余额、跨区间课程和不同报销状态。
// Cover multiple pages, missing/zero balances, overlapping courses and distinct claim states.
function fixtureData(): ManagerReportData {
  const applications: TeamApplication[] = [];
  for (let id = 1; id <= 8; id++) applications.push({
    applicationId: id, applicationNumber: 'APP-' + id, employeeId: 1, employeeNumber: 'EMP-1', employeeName: 'Alex',
    courseId: id, courseCode: 'CRS-' + id, courseName: id === 1 ? '=SUM(1,2)' : 'Course "' + id + '"',
    categoryName: id === 2 ? 'INTERNAL' : 'EXTERNAL', domainName: 'SKILL', providerName: 'Provider',
    startDate: '2026-10-01', endDate: '2026-10-10', startTime: '09:00:00', trainingDays: 6, courseFee: 100,
    status: id === 8 ? 'REJECTED' : 'APPROVED', justification: '', dissemination: null, submittedAt: '2026-09-01T10:00:00',
    reviewedAt: null, reviewerName: null, reviewComment: null, decision: null, version: 0, canApprove: false
  });
  return {
    team: { year: 2026, members: [
      { employeeId: 1, employeeNumber: 'EMP-1', fullName: 'Alex', designationName: 'Professional', remainingBudget: 0, remainingDays: 0, reimbursedThisYear: 0 },
      { employeeId: 2, employeeNumber: 'EMP-2', fullName: 'Sam', designationName: 'Professional', remainingBudget: null, remainingDays: null, reimbursedThisYear: 0 }
    ] }, applications,
    claims: ['SUBMITTED', 'APPROVED', 'REIMBURSED', 'REJECTED', 'WITHDRAWN', 'REIMBURSED'].map(function (status, i) {
      return { claimId: i + 1, claimNumber: 'CLM-' + (i + 1), applicationId: i + 1, applicationNumber: 'APP-' + (i + 1),
        claimAmount: i === 2 ? 0.1 : i === 5 ? 0.2 : 100, status: status as ManagerReportData['claims'][number]['status'],
        submittedAt: '2026-10-08T09:00:00', reviewedBy: null, reviewComment: null, reviewedAt: null,
        reimbursedAt: null, updatedAt: '2026-10-08T09:00:00', version: 0, application: applications[i] };
    })
  };
}

describe('Manager Reports', function () {
  let data: ManagerReportData;
  let service: { load: ReturnType<typeof vi.fn> };
  beforeEach(function () {
    data = fixtureData(); service = { load: vi.fn(function () { return of(data); }) };
    TestBed.configureTestingModule({ imports: [ManagerReportsComponent], providers: [{ provide: ManagerReportService, useValue: service }] });
  });
  it('filters overlapping courses, category and employee; excludes rejected applications', function () {
    const page = TestBed.createComponent(ManagerReportsComponent).componentInstance;
    page.from = '2026-10-05'; page.to = '2026-10-06';
    expect(page.attendance.length).toBe(7);
    page.category = 'INTERNAL'; expect(page.attendance.length).toBe(1);
    page.employeeId = '2'; expect(page.attendance.length).toBe(0);
    page.employeeId = ''; page.from = '2026-10-11'; expect(page.invalidRange).toBe(true); expect(page.total).toBe(0);
  });
  it('sorts before paging and exports all filtered rows with safe CSV escaping', function () {
    const fixture = TestBed.createComponent(ManagerReportsComponent); fixture.detectChanges(); const page = fixture.componentInstance;
    expect(fixture.nativeElement.querySelectorAll('tbody tr').length).toBe(5);
    page.sort.toggle('courseId'); page.sort.toggle('courseId'); page.page = 2; fixture.detectChanges();
    expect(page.visibleAttendance.map(function (row) { return row.courseId; })).toEqual([2, 1]);
    const csv = page.csv(); expect(csv.charCodeAt(0)).toBe(0xfeff); expect(csv.split('\r\n').length).toBe(8);
    expect(csv).toContain('"\'=SUM(1,2)"'); expect(csv).toContain('"Course ""2"""');
    page.category = 'INTERNAL'; page.resetPage(); expect(page.csv().split('\r\n').length).toBe(2);
    expect(fixture.nativeElement.textContent).not.toMatch(/[\u3400-\u9fff]/);
  });
  it('retains unallocated employees and sums payable/paid states without double counting', function () {
    const fixture = TestBed.createComponent(ManagerReportsComponent); const page = fixture.componentInstance;
    page.select('budget'); fixture.detectChanges();
    expect(page.budgets[0]).toMatchObject({ remainingBudget: 0, pending: 100, awaitingPayment: 100, reimbursed: 0.3 });
    expect(page.budgets[1]).toMatchObject({ remainingBudget: null, pending: 0, awaitingPayment: 0, reimbursed: 0 });
    expect(fixture.nativeElement.textContent).toContain('Not allocated');
    expect(fixture.nativeElement.textContent).toContain('$0.00');
    expect(fixture.nativeElement.querySelector('app-english-date-input')).toBeNull();
    expect(page.csv()).toContain('Not allocated');
  });
  it('filters claims by submitted date and status and keeps them read-only', function () {
    const fixture = TestBed.createComponent(ManagerReportsComponent); const page = fixture.componentInstance;
    page.select('claims'); page.from = '2026-10-08'; page.to = '2026-10-08'; page.status = 'REIMBURSED'; fixture.detectChanges();
    expect(page.claims.length).toBe(2); expect(page.csv().split('\r\n').length).toBe(3);
    expect(fixture.nativeElement.textContent).not.toContain('Record payment');
    page.from = '2026-10-09'; page.to = ''; expect(page.claims.length).toBe(0);
  });
  // 点击导出生成完整筛选结果的 CSV 文件，不受当前页码限制。
  // Clicking Export creates a CSV of the full filtered result regardless of the current page.
  it('wires the export button to a CSV download containing all filtered rows', function () {
    const fixture = TestBed.createComponent(ManagerReportsComponent); const page = fixture.componentInstance;
    page.page = 2; fixture.detectChanges();
    const createUrl = vi.fn(function (_blob: Blob) { return 'blob:report-test'; });
    const revokeUrl = vi.fn();
    vi.stubGlobal('URL', { createObjectURL: createUrl, revokeObjectURL: revokeUrl });
    const anchorClick = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function () {});
    vi.useFakeTimers();
    try {
      const buttons = Array.from(fixture.nativeElement.querySelectorAll('button')) as HTMLButtonElement[];
      buttons.find(function (button) { return button.textContent!.includes('Export CSV'); })!.click();
      expect(createUrl).toHaveBeenCalledOnce(); expect(anchorClick).toHaveBeenCalledOnce();
      const blob = createUrl.mock.calls[0][0];
      const link = anchorClick.mock.instances[0] as HTMLAnchorElement;
      expect(link.download).toBe('team-attendance.csv'); expect(blob.type).toBe('text/csv;charset=utf-8;');
      expect(blob.size).toBe(new Blob([page.csv()]).size); expect(page.csv().split('\r\n').length).toBe(8);
      vi.runAllTimers(); expect(revokeUrl).toHaveBeenCalledWith('blob:report-test');
    } finally { anchorClick.mockRestore(); vi.unstubAllGlobals(); vi.useRealTimers(); }
  });
  it('clears stale results and prevents exports after loading fails', function () {
    const fixture = TestBed.createComponent(ManagerReportsComponent); const page = fixture.componentInstance;
    service.load.mockReturnValue(throwError(function () { return new Error('Team records changed. Please refresh the reports.'); }));
    page.load(); fixture.detectChanges();
    expect(page.data()).toBeNull(); expect(page.total).toBe(0);
    const buttons = Array.from(fixture.nativeElement.querySelectorAll('button')) as HTMLButtonElement[];
    expect(buttons.find(function (button) { return button.textContent!.includes('Export CSV'); })!.disabled).toBe(true);
    expect(fixture.nativeElement.textContent).toContain('Try Again');
  });
});
