import { TestBed } from '@angular/core/testing';
import { HttpErrorResponse } from '@angular/common/http';
import { Observable, of, Subject, throwError } from 'rxjs';
import { TeamTrainingComponent } from './team-training.component';
import { TeamTrainingService } from '../../../services/team-training.service';
import type { TeamMemberTraining, TeamTrainingDetail, TeamTrainingOverview, TeamTrainingRecord } from '../../../models/team-training.model';

// 数据仅用于测试，包含未分配额度和真正的零余额。
// Test-only data includes both unallocated allowance and actual zero balances.
function member(id: number): TeamMemberTraining {
  return { employeeNumber: 'EMP-' + String(id).padStart(6, '0'), employeeId: id, fullName: 'Employee ' + String(id).padStart(2, '0'), designationName: 'Professional',
    remainingBudget: id === 1 ? null : 0, remainingDays: id === 1 ? null : 0, reimbursedThisYear: 150.3 };
}
// 已批准与已完成课程都使用真实接口相同的数据结构。
// Use the real API shape for approved and completed training fixtures.
function training(id: number): TeamTrainingRecord {
  return { courseId: 1, courseCode: 'CRS-' + String(1).padStart(6, '0'), applicationNumber: 'APP-' + String(id).padStart(6, '0'), applicationId: id, courseName: 'Course ' + id, domainName: 'TECHNOLOGY', categoryName: 'EXTERNAL', providerName: 'Provider',
    startDate: '2026-09-01', endDate: '2026-09-02', startTime: '09:00:00', trainingDays: 2, courseFee: 400,
    status: id % 2 ? 'APPROVED' : 'COMPLETED', justification: 'Learn skills', dissemination: null,
    experienceComments: id % 2 ? null : 'Useful training feedback', completedAt: id % 2 ? null : '2026-09-03T10:00:00' };
}
class TeamStub {
  members: TeamMemberTraining[] = []; records: TeamTrainingRecord[] = [];
  // 独立建立多页员工与课程数据。
  // Build independent multi-page employee and course fixtures.
  constructor() { for (let id = 1; id <= 12; id++) this.members.push(member(id)); for (let id = 1; id <= 8; id++) this.records.push(training(id)); }
  // 返回年度标签由服务端提供的列表。
  // Return the list with its server-provided year label.
  getTeam(): Observable<TeamTrainingOverview> { return of({ year: 2026, members: this.members }); }
  // 按员工返回详情，供切换和授权错误测试替换。
  // Return details by employee so switching and authorization failures can be tested.
  getEmployee(id: number): Observable<TeamTrainingDetail> { return of({ year: 2026, member: member(id), records: this.records }); }
}

describe('Team Training', function () {
  let service: TeamStub;
  beforeEach(function () { service = new TeamStub(); TestBed.configureTestingModule({ imports: [TeamTrainingComponent], providers: [{ provide: TeamTrainingService, useValue: service }] }); });
  // 原生 dialog 方法仅在测试 DOM 中替代。
  // Substitute native dialog methods only in the test DOM.
  function rendered() {
    const fixture = TestBed.createComponent(TeamTrainingComponent); fixture.detectChanges();
    const dialog: HTMLDialogElement = fixture.nativeElement.querySelector('dialog');
    dialog.showModal = function () { dialog.setAttribute('open', ''); }; dialog.close = function () { dialog.removeAttribute('open'); };
    return fixture;
  }
  it('distinguishes missing allowance from zero and retains employees without training', function () {
    const fixture = rendered(); const element: HTMLElement = fixture.nativeElement;
    expect(element.querySelectorAll('tbody tr').length).toBe(5);
    expect(element.querySelector('tbody tr')!.textContent).toContain('Not allocated');
    expect(element.querySelectorAll('tbody tr')[1].textContent).toContain('$0.00');
    expect(element.textContent).toContain('2026'); expect(element.textContent).not.toMatch(/[\u3400-\u9fff]/);
    service.records = []; const page = fixture.componentInstance; page.openMember(service.members[0]); fixture.detectChanges();
    expect(element.textContent).toContain('no approved or completed training');
    expect(element.querySelector('.summary')!.textContent).toContain('Not allocated');
  });
  it('preserves employee pagination and search when returning from independently paged course records', function () {
    const fixture = rendered(); const page = fixture.componentInstance;
    fixture.nativeElement.querySelector('nav[aria-label="Team members pagination"] [aria-label="Page 2"]').click(); fixture.detectChanges();
    page.openMember(page.visibleMembers[0]); fixture.detectChanges(); expect(page.visibleRecords.length).toBe(5);
    fixture.nativeElement.querySelector('nav[aria-label="Training records pagination"] [aria-label="Page 2"]').click(); fixture.detectChanges();
    expect(page.visibleRecords.length).toBe(3); page.back(); fixture.detectChanges(); expect(page.currentEmployeePage).toBe(2);
    page.employeeSearch.set('Employee 12'); page.employeePage.set(1); page.openMember(page.filteredMembers[0]); page.back();
    expect(page.employeeSearch()).toBe('Employee 12'); expect(page.visibleMembers.length).toBe(1);
  });
  it('filters training independently and shows completion feedback only for completed courses', function () {
    const fixture = rendered(); const page = fixture.componentInstance; page.openMember(service.members[1]); fixture.detectChanges();
    page.courseStatus.set('COMPLETED'); expect(page.filteredRecords.length).toBe(4);
    page.courseSearch.set('Course 2'); expect(page.filteredRecords.length).toBe(1);
    page.openCourse(page.filteredRecords[0]); fixture.detectChanges();
    const dialog: HTMLDialogElement = fixture.nativeElement.querySelector('dialog');
    expect(dialog.textContent).toContain('Useful training feedback'); expect(dialog.textContent).toContain('Not provided');
    expect(dialog.querySelector('textarea')).toBeNull(); expect(dialog.textContent).not.toContain('Approve');
    page.closeCourse(); page.openCourse(service.records[0]); fixture.detectChanges(); expect(dialog.textContent).not.toContain('Training Feedback');
    expect(dialog.textContent).toContain('Approved');
  });
  it('ignores late responses after switching employees or returning to the team list', function () {
    const stale = new Subject<TeamTrainingDetail>(); const read = vi.spyOn(service, 'getEmployee').mockReturnValue(stale);
    const fixture = rendered(); const page = fixture.componentInstance; page.openMember(service.members[0]); page.back();
    read.mockReturnValue(of({ year: 2026, member: member(2), records: [] })); page.openMember(service.members[1]);
    stale.next({ year: 2026, member: member(1), records: service.records });
    expect(page.detail()!.member.employeeId).toBe(2); expect(page.detail()!.records).toEqual([]);
  });
  it('keeps loading, failures and empty results distinct and clears inaccessible details', function () {
    const pending = new Subject<TeamTrainingOverview>(); const read = vi.spyOn(service, 'getTeam').mockReturnValue(pending);
    const fixture = rendered(); const page = fixture.componentInstance;
    expect(fixture.nativeElement.textContent).toContain('Loading team members'); pending.error(new HttpErrorResponse({ status: 500 })); fixture.detectChanges();
    expect(fixture.nativeElement.textContent).not.toContain('no direct reports');
    read.mockReturnValue(of({ year: 2026, members: [] })); page.load(); fixture.detectChanges(); expect(fixture.nativeElement.textContent).toContain('no direct reports');
    vi.spyOn(service, 'getEmployee').mockReturnValue(throwError(function () { return new HttpErrorResponse({ status: 403 }); }));
    page.overview.set({ year: 2026, members: [member(1)] });
    page.openMember(member(1)); fixture.detectChanges(); expect(page.detail()).toBeNull();
    expect(fixture.nativeElement.textContent).toContain('no longer available'); expect(fixture.nativeElement.querySelector('.summary').textContent).toContain('—');
  });
  it('rejects mismatched employee detail responses rather than showing another person', function () {
    vi.spyOn(service, 'getEmployee').mockReturnValue(of({ year: 2026, member: member(2), records: service.records }));
    const fixture = rendered(); const page = fixture.componentInstance; page.openMember(member(1));
    expect(page.detail()).toBeNull(); expect(page.detailError()).toContain('could not be verified');
  });
  // 验证详情位于所选员工下方，切换或分页时不会残留旧员工资料。
  // Verify inline placement and clear previous details when toggling employees or changing pages.
  it('expands beneath the selected row, toggles closed and collapses on employee pagination', function () {
    const fixture = rendered(); const element: HTMLElement = fixture.nativeElement;
    const first = element.querySelector<HTMLButtonElement>('.member-row .expand-button')!;
    first.click(); fixture.detectChanges();
    expect(first.getAttribute('aria-expanded')).toBe('true');
    expect(element.querySelectorAll('.member-row').length).toBe(5);
    expect(element.querySelector('.member-row')!.nextElementSibling!.classList.contains('member-detail-row')).toBe(true);
    expect(element.querySelector('h1')!.textContent).toContain('Team Training');
    expect(element.querySelectorAll('.member-detail-row').length).toBe(1);
    first.click(); fixture.detectChanges();
    expect(element.querySelector('.member-detail-row')).toBeNull();
    first.click(); fixture.detectChanges();
    element.querySelectorAll<HTMLButtonElement>('.member-row .expand-button')[1].click(); fixture.detectChanges();
    expect(element.querySelectorAll('.member-detail-row').length).toBe(1);
    expect(element.querySelector('.member-identity')!.textContent).toContain('Employee 02');
    element.querySelector<HTMLButtonElement>('nav[aria-label="Team members pagination"] [aria-label="Page 2"]')!.click(); fixture.detectChanges();
    expect(element.querySelector('.member-detail-row')).toBeNull();
    expect(fixture.componentInstance.selectedMember()).toBeNull();
  });

});
