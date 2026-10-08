import { TestBed } from '@angular/core/testing';
import { HttpErrorResponse } from '@angular/common/http';
import { provideRouter } from '@angular/router';
import { CourseApplicationService } from '../../../services/course-application.service';
import type { ApplicationSubmission } from '../../../models/personal-application.model';
import { of, throwError, Observable, Subject } from 'rxjs';
import { ApplyCourseComponent } from './apply-course.component';
import { CourseService } from '../../../services/course.service';
import type { CourseCatalogue } from '../../../models/course.model';

// 测试数据仅存在于测试中，不会写入数据库或真实页面。
// These fixtures exist only in tests and never enter the database or live page.
const catalogue: CourseCatalogue = {
  courses: [
    { courseId: 1, courseName: 'Java Basics', categoryId: 1, domainId: 10, providerId: 20, active: true, createdAt: '2026-10-01T09:00:00', updatedAt: '2026-10-02T10:00:00' },
    { courseId: 2, courseName: 'Java Leadership', categoryId: 2, domainId: 11, providerId: 20, active: true, createdAt: null, updatedAt: null },
    { courseId: 3, courseName: 'Data Basics', categoryId: 2, domainId: 10, providerId: 20, active: true, createdAt: null, updatedAt: null }
  ],
  batches: [
    { batchId: 100, courseId: 1, batchStatus: 'OPEN', batchSize: 20, enrolledCount: 3, startDate: '2026-10-12', startTime: '09:00:00', duration: 5, trainingDays: 3, courseFee: 250, createdAt: null, updatedAt: null },
    { batchId: 101, courseId: 1, batchStatus: 'OPEN', batchSize: 20, enrolledCount: 3, startDate: '2026-10-19', startTime: '13:00:00', duration: 0.5, trainingDays: 0.5, courseFee: 125, createdAt: null, updatedAt: null }
  ],
  categories: [ { categoryId: 1, categoryCode: 'INT', categoryName: 'INTERNAL' }, { categoryId: 2, categoryCode: 'EXT', categoryName: 'EXTERNAL' } ],
  domains: [ { domainId: 10, domainCode: 'TECH', domainName: 'TECHNOLOGY', active: true }, { domainId: 11, domainCode: 'BUS', domainName: 'BUSINESS', active: true } ],
  providers: [ { providerId: 20, providerName: 'Test Provider', contactEmail: null, contactPhone: null, website: null, active: true } ]
};

class CatalogueStub {
  fail = false;
  // 模拟成功或失败的网络响应，验证页面行为。
  // Simulate successful or failed responses to verify page behavior.
  getCatalogue(): Observable<CourseCatalogue> {
    if (this.fail) return throwError(function () { return new Error('Network unavailable'); });
    return of(catalogue);
  }
}

class ApplicationStub {
  requests: { batchId: number; justification: string; dissemination: string | null }[] = [];
  response = new Subject<ApplicationSubmission>();
  // 使用可控响应验证等待、失败和成功状态。
  // Control the response to verify pending, failed and successful submissions.
  submitApplication(batchId: number, justification: string, dissemination: string | null): Observable<ApplicationSubmission> {
    this.requests.push({ batchId, justification, dissemination });
    return this.response;
  }
}

describe('Course catalogue', function () {
  let service: CatalogueStub;
  let applications: ApplicationStub;
  // 每个测试独立创建服务替身，避免共享失败状态。
  // Create a fresh service stub for every test to avoid sharing failure state.
  beforeEach(async function () {
    service = new CatalogueStub();
    applications = new ApplicationStub();
    await TestBed.configureTestingModule({
      imports: [ApplyCourseComponent],
      providers: [provideRouter([]), { provide: CourseService, useValue: service }, { provide: CourseApplicationService, useValue: applications }]
    }).compileComponents();
  });

  // 名称、分类和领域必须共同满足，清空后恢复所有记录。
  // Require all three filters to match and restore all records when cleared.
  it('combines filters and clears them', async function () {
    const fixture = TestBed.createComponent(ApplyCourseComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    const page = fixture.componentInstance;
    page.search.set('  JAVA  ');
    page.domainId.set('10');
    expect(page.filteredCourses.length).toBe(1);
    expect(page.filteredCourses[0].courseId).toBe(1);
    page.categoryId.set('2');
    expect(page.filteredCourses.length).toBe(0);
    page.clearFilters();
    expect(page.filteredCourses.length).toBe(3);
  });

  // 验证员工所需字段、批次分行、实际天数和可用的提交按钮。
  // Verify staff fields, separate batch rows, actual training days and the available submission action.
  it('renders staff batch details without administrative fields', async function () {
    const fixture = TestBed.createComponent(ApplyCourseComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    const element: HTMLElement = fixture.nativeElement;
    const headings: string[] = [];
    for (const heading of element.querySelectorAll('th')) headings.push(heading.textContent!.trim());
    expect(headings).toEqual(['Course Name', 'Domain', 'Category', 'Batch ID', 'Start Date', 'Start Time', 'Training Days', 'Course Fee', 'Batch Size', 'Apply']);
    const rows = element.querySelectorAll('tbody tr');
    expect(rows.length).toBe(4);
    const cells = rows[0].querySelectorAll('td');
    expect(cells[0].textContent).toContain('Java Basics');
    expect(cells[1].textContent).toContain('TECHNOLOGY');
    expect(cells[2].textContent).toContain('INTERNAL');
    expect(cells[4].textContent).toContain('12 Oct 2026');
    expect(cells[3].textContent!.trim()).toBe('100');
    expect(cells[5].textContent!.trim()).toBe('09:00');
    expect(cells[6].textContent!.trim()).toBe('3');
    expect(cells[7].textContent).toContain('250.00');
    expect(cells[8].textContent!.trim()).toBe('3 / 20');
    expect(rows[1].textContent).toContain('19 Oct 2026');
    expect(rows[1].textContent).toContain('125.00');
    expect(rows[2].querySelector('td')!.title).toContain('No open batches');
    expect(rows[0].querySelector<HTMLButtonElement>('.submit-button')!.disabled).toBe(false);
    expect(rows[2].querySelector<HTMLButtonElement>('.submit-button')!.disabled).toBe(true);
    expect(element.querySelector('.balance-section')).toBeNull();
    fixture.componentInstance.domainId.set('10');
    fixture.componentInstance.search.set('java');
    expect(fixture.componentInstance.courseRows.length).toBe(2);
  });

  // 请求失败显示错误和重试，不能误报没有课程。
  // Report request failures with retry rather than incorrectly claiming no courses exist.
  it('allows retry after a failed request', async function () {
    service.fail = true;
    const fixture = TestBed.createComponent(ApplyCourseComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    const page = fixture.componentInstance;
    expect(page.errorMessage()).toContain('Unable to load');
    expect(fixture.nativeElement.querySelector('[role="alert"]')).not.toBeNull();
    service.fail = false;
    page.loadCourses();
    await fixture.whenStable();
    expect(page.errorMessage()).toBe('');
    expect(page.filteredCourses.length).toBe(3);
  });

  // 当前课程引用的领域缺少名称时，仍可通过 ID 筛选且不虚构名称。
  // Keep ID-based filtering available when a referenced domain name is unavailable.
  it('retains a filter option for a missing domain reference', function () {
    const page = TestBed.createComponent(ApplyCourseComponent).componentInstance;
    page.catalogue.set({ ...catalogue, domains: [] });
    expect(page.domainOptions[0]).toEqual({ id: 10, label: 'Domain #10' });
    page.domainId.set('10');
    expect(page.filteredCourses.length).toBe(2);
  });
  // 同一课程的多个批次分别占一行，筛选缩小结果后仍显示有效页。
  // Paginate multiple offerings as separate rows and keep a valid page when filters shrink results.
  it('paginates offerings rather than course definitions', function () {
    const page = TestBed.createComponent(ApplyCourseComponent).componentInstance;
    const batches = [];
    for (let i = 0; i < 7; i++) batches.push({ ...catalogue.batches[0], batchId: 100 + i });
    page.catalogue.set({ ...catalogue, courses: [catalogue.courses[0]], batches });
    expect(page.visibleRows.length).toBe(5);
    page.page.set(2); expect(page.visibleRows.length).toBe(2);
    expect(page.visibleRows[0].batch!.batchId).toBe(105);
    page.search.set('No match'); expect(page.currentPage).toBe(1);
    expect(page.visibleRows.length).toBe(0);
    page.clearFilters(); expect(page.page()).toBe(1);
  });

  // 点击对应批次打开表单，填写期间不发送申请；原生弹窗方法仅在测试环境替代。
  // Open the selected batch without submitting; substitute native dialog methods only in the test DOM.
  async function createApplicationForm() {
    const fixture = TestBed.createComponent(ApplyCourseComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    const dialog: HTMLDialogElement = fixture.nativeElement.querySelector('dialog');
    dialog.showModal = function () { dialog.setAttribute('open', ''); };
    dialog.close = function () { dialog.removeAttribute('open'); };
    const buttons = fixture.nativeElement.querySelectorAll('tbody .submit-button');
    buttons[1].click();
    fixture.detectChanges();
    await fixture.whenStable();
    return { fixture, page: fixture.componentInstance, dialog };
  }

  // 表单必须来自点击的批次，并显示必填和选填内容。
  // The form must use the clicked batch and expose required and optional fields.
  it('opens the selected batch without sending a request', async function () {
    const { fixture, page, dialog } = await createApplicationForm();
    expect(page.selected()!.batch!.batchId).toBe(101);
    expect(dialog.hasAttribute('open')).toBe(true);
    expect(dialog.textContent).toContain('19 Oct 2026');
    expect(dialog.textContent).toContain('3 / 20 (enrolled / maximum)');
    expect(dialog.querySelector('textarea[required]')).not.toBeNull();
    expect(dialog.textContent).toContain('Work Coverage / Dissemination');
    expect(applications.requests.length).toBe(0);
    page.closeApplication(); fixture.detectChanges();
    expect(page.selected()).toBeNull();
  });

  // 空白理由和超长输入不会发送请求。
  // Blank reasons and excessive text must never reach the API.
  it('validates required and maximum lengths before submitting', async function () {
    const { page } = await createApplicationForm();
    page.justification = '   '; page.submitApplication();
    page.justification = 'x'.repeat(256); page.submitApplication();
    page.justification = 'Useful training'; page.dissemination = 'x'.repeat(1001); page.submitApplication();
    expect(applications.requests.length).toBe(0);
    expect(page.submitError()).toContain('255');
  });

  // 通过真实表单事件提交，等待期间防止双击，成功后显示确认和列表链接。
  // Submit through the form event, block duplicates while pending and show confirmation with a list link on success.
  it('submits once and confirms only after the API succeeds', async function () {
    const { fixture, page, dialog } = await createApplicationForm();
    const reason: HTMLTextAreaElement = dialog.querySelector('#application-reason')!;
    reason.value = '  Improve Java skills  '; reason.dispatchEvent(new Event('input'));
    const coverage: HTMLTextAreaElement = dialog.querySelector('#application-dissemination')!;
    coverage.value = '  Team will cover support  '; coverage.dispatchEvent(new Event('input'));
    fixture.detectChanges(); await fixture.whenStable();
    dialog.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    page.submitApplication(); page.closeApplication();
    expect(applications.requests).toEqual([{ batchId: 101, justification: 'Improve Java skills', dissemination: 'Team will cover support' }]);
    expect(page.submitting()).toBe(true); expect(page.selected()).not.toBeNull();
    const escape = new Event('cancel', { cancelable: true }); page.onDialogCancel(escape);
    expect(escape.defaultPrevented).toBe(true); expect(dialog.hasAttribute('open')).toBe(true);
    expect(page.successMessage()).toBe('');
    applications.response.next({ applicationId: 77, batchId: 101, applicationStatus: 'APPLIED' });
    fixture.detectChanges();
    expect(page.successMessage()).toContain('#77'); expect(page.submitting()).toBe(false);
    expect(page.selected()).toBeNull(); expect(dialog.hasAttribute('open')).toBe(false);
    expect(page.justification).toBe('');
    expect(fixture.nativeElement.querySelector('.submission-success a').getAttribute('href')).toBe('/staff/applications');
    expect(page.canApply(page.courseRows[1])).toBe(false);
  });

  // 业务拒绝保留填写内容，空白交接内容作为 null 提交。
  // Preserve input after business rejection and send blank optional coverage as null.
  it('preserves input after rejection and allows correction', async function () {
    const { page } = await createApplicationForm();
    page.justification = 'Improve skills'; page.dissemination = '  '; page.submitApplication();
    expect(applications.requests[0].dissemination).toBeNull();
    applications.response.error(new HttpErrorResponse({ status: 400, error: { message: 'Insufficient training days.' } }));
    expect(page.justification).toBe('Improve skills'); expect(page.selected()).not.toBeNull();
    expect(page.submitError()).toBe('Insufficient training days.');
    expect(page.canApply(page.selected()!)).toBe(true);
  });

  // 网络中断可能发生在保存以后，禁止盲目重发并提供核对入口。
  // A network failure may happen after saving, so block blind retries and offer a verification link.
  it('blocks resubmission when the write outcome is unknown', async function () {
    const { page, fixture, dialog } = await createApplicationForm();
    page.justification = 'Improve skills'; page.submitApplication();
    applications.response.error(new HttpErrorResponse({ status: 0 }));
    page.submitApplication(); fixture.detectChanges();
    expect(applications.requests.length).toBe(1);
    expect(page.submitError()).toContain('Check My Applications');
    expect(dialog.querySelector('a')!.getAttribute('href')).toBe('/staff/applications');
    page.closeApplication(); page.openApplication(page.courseRows[1]);
    expect(page.selected()).toBeNull();
  });

  // 验证同名课程的第二期详情与申请表使用相同批次，查看本身不写入数据。
  // Verify that details and the application form use the same second batch without writing during viewing.
  it('opens course details and transitions to the matching application form', async function () {
    const fixture = TestBed.createComponent(ApplyCourseComponent);
    fixture.detectChanges(); await fixture.whenStable();
    for (const dialog of fixture.nativeElement.querySelectorAll('dialog') as NodeListOf<HTMLDialogElement>) {
      dialog.showModal = function () { dialog.setAttribute('open', ''); };
      dialog.close = function () { dialog.removeAttribute('open'); };
    }
    fixture.nativeElement.querySelectorAll('.course-link')[1].click();
    fixture.detectChanges();
    const details: HTMLDialogElement = fixture.nativeElement.querySelector('.details-dialog');
    expect(details.open).toBe(true);
    expect(details.textContent).toContain('19 Oct 2026');
    expect(details.textContent).toContain('13:00');
    expect(details.textContent).toContain('125.00');
    expect(details.textContent).toContain('Test Provider');
    expect(details.textContent).toContain('3 / 20');
    expect(applications.requests.length).toBe(0);
    details.querySelector<HTMLButtonElement>('.submit-button')!.click();
    fixture.detectChanges();
    expect(details.open).toBe(false);
    expect(fixture.componentInstance.details()).toBeNull();
    expect(fixture.componentInstance.selected()!.batch!.batchId).toBe(101);
    expect(fixture.nativeElement.querySelector('dialog.application-dialog').open).toBe(true);
    expect(applications.requests.length).toBe(0);
  });

  // 无开放批次的课程仍可查看，禁用申请并支持 Escape 关闭。
  // Allow viewing courses without open batches while disabling Apply and supporting Escape.
  it('shows unavailable course details and clears them on Escape', async function () {
    const fixture = TestBed.createComponent(ApplyCourseComponent);
    fixture.detectChanges(); await fixture.whenStable();
    const dialog: HTMLDialogElement = fixture.nativeElement.querySelector('.details-dialog');
    dialog.showModal = function () { dialog.setAttribute('open', ''); };
    dialog.close = function () { dialog.removeAttribute('open'); };
    fixture.nativeElement.querySelectorAll('.course-link')[2].click();
    fixture.detectChanges();
    expect(dialog.textContent).toContain('No open batches');
    expect(dialog.querySelector<HTMLButtonElement>('.submit-button')!.disabled).toBe(true);
    fixture.componentInstance.applyFromDetails();
    expect(fixture.componentInstance.selected()).toBeNull();
    const event = new Event('cancel', { cancelable: true });
    dialog.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
    expect(dialog.open).toBe(false);
    expect(fixture.componentInstance.details()).toBeNull();
    expect(applications.requests.length).toBe(0);
  });

  // 已提交或结果未知的批次在详情中也不能重复申请。
  // Prevent repeat applications from details for submitted batches or uncertain submission outcomes.
  it('retains duplicate-submission protection inside details', async function () {
    const fixture = TestBed.createComponent(ApplyCourseComponent);
    fixture.detectChanges(); await fixture.whenStable();
    const dialog: HTMLDialogElement = fixture.nativeElement.querySelector('.details-dialog');
    dialog.showModal = function () { dialog.setAttribute('open', ''); };
    fixture.componentInstance.blockedBatches.set(new Set([100]));
    fixture.nativeElement.querySelector('.course-link').click();
    fixture.detectChanges();
    expect(dialog.querySelector<HTMLButtonElement>('.submit-button')!.disabled).toBe(true);
    expect(dialog.textContent).toContain('Check My Applications');
    fixture.componentInstance.applyFromDetails();
    expect(fixture.componentInstance.selected()).toBeNull();
    expect(applications.requests.length).toBe(0);
  });
  // 点击表头对全部批次排序后再分页，不会提交申请；费用按数字比较。
  // Header clicks sort all batches before paging and never submit applications; fees compare numerically.
  it('sorts every batch before pagination and resets the page through header clicks', async function () {
    const fixture = TestBed.createComponent(ApplyCourseComponent);
    fixture.detectChanges(); await fixture.whenStable();
    const page = fixture.componentInstance;
    page.catalogue.set({ ...catalogue, courses: [catalogue.courses[0]], batches: [100, 2, 40, 10, 0, 300, 5].map(function (fee, index) {
      return { ...catalogue.batches[0], batchId: 100 + index, courseFee: fee };
    }) });
    page.page.set(2); fixture.detectChanges();
    const header: HTMLTableCellElement = fixture.nativeElement.querySelector('th[sortKey="batch.courseFee"]');
    header.querySelector('button')!.click(); fixture.detectChanges();
    expect(page.page()).toBe(1); expect(header.getAttribute('aria-sort')).toBe('ascending');
    expect(page.visibleRows.map(function (r) { return r.batch!.courseFee; })).toEqual([0, 2, 5, 10, 40]);
    header.querySelector('button')!.click(); fixture.detectChanges();
    expect(header.getAttribute('aria-sort')).toBe('descending');
    expect(page.visibleRows.map(function (r) { return r.batch!.courseFee; })).toEqual([300, 100, 40, 10, 5]);
    expect(applications.requests.length).toBe(0);
  });

});
