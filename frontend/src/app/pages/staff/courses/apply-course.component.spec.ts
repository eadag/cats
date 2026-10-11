import { ViewportScroller } from '@angular/common';
import { TestBed } from '@angular/core/testing';
import { HttpErrorResponse } from '@angular/common/http';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { ApplyCourseState } from './apply-course-state';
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
    { courseCode: 'CRS-' + String(1).padStart(6, '0'), courseId: 1, duration: 5, courseName: 'Java Basics', courseFee: 125, categoryId: 1, domainId: 10, providerId: 20, active: true, createdAt: '2026-10-01T09:00:00', updatedAt: '2026-10-02T10:00:00' },
    { courseCode: 'CRS-' + String(2).padStart(6, '0'), courseId: 2, duration: 5, courseName: 'Java Leadership', courseFee: 20, categoryId: 2, domainId: 11, providerId: 20, active: true, createdAt: null, updatedAt: null },
    { courseCode: 'CRS-' + String(3).padStart(6, '0'), courseId: 3, duration: 5, courseName: 'Data Basics', courseFee: 250, categoryId: 2, domainId: 10, providerId: 20, active: true, createdAt: null, updatedAt: null }
  ],
  batches: [
    { courseCode: 'CRS-' + String(1).padStart(6, '0'), batchId: 100, courseId: 1, batchStatus: 'OPEN', batchSize: 20, enrolledCount: 3, startDate: '2026-10-12', startTime: '09:00:00', duration: 5, trainingDays: 3, courseFee: 250, createdAt: null, updatedAt: null },
    { courseCode: 'CRS-' + String(1).padStart(6, '0'), batchId: 101, courseId: 1, batchStatus: 'OPEN', batchSize: 20, enrolledCount: 3, startDate: '2026-10-19', startTime: '13:00:00', duration: 0.5, trainingDays: 0.5, courseFee: 125, createdAt: null, updatedAt: null }
  ],
  categories: [ { categoryId: 1, categoryCode: 'INT', categoryName: 'INTERNAL' }, { categoryId: 2, categoryCode: 'EXT', categoryName: 'EXTERNAL' } ],
  domains: [ { domainId: 10, domainCode: 'TECH', domainName: 'TECHNOLOGY', active: true }, { domainId: 11, domainCode: 'BUS', domainName: 'BUSINESS', active: true } ],
  providers: [ { providerId: 20, providerName: 'Test Provider', contactEmail: null, contactPhone: null, website: null, active: true } ]
};

class CatalogueStub {
  // 独立模拟评价分页，课程目录不包含个人反馈。
  // Stub review pages separately from the course catalogue.
  getReviews(courseId: number, page: number): Observable<import('../../../models/course-review.model').CourseReviewPage> { return of({items: [], totalItems: 0, page, pageSize: 4}); }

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

describe('Course catalogue and routed application pages', function () {
  let service: CatalogueStub;
  let applications: ApplicationStub;

  // 使用真实路由验证页面跳转、刷新入口和返回状态。
  // Use real routes to verify navigation, direct entry and return state.
  beforeEach(async function () {
    service = new CatalogueStub();
    applications = new ApplicationStub();
    await TestBed.configureTestingModule({
      imports: [ApplyCourseComponent],
      providers: [provideRouter([
        {path: 'staff/apply-course', providers: [ApplyCourseState], children: [
          {path: '', pathMatch: 'full', component: ApplyCourseComponent},
          {path: ':courseId/apply', component: ApplyCourseComponent, data: {applicationForm: true}},
          {path: ':courseId', component: ApplyCourseComponent}
        ]}
      ]), {provide: ViewportScroller, useValue: {scrollToPosition: function () {}}}, {provide: CourseService, useValue: service}, {provide: CourseApplicationService, useValue: applications}]
    }).compileComponents();
  });

  // 等待路由与表单稳定后再检查实际页面内容。
  // Wait for routing and forms to settle before inspecting rendered content.
  async function settle(harness: RouterTestingHarness) {
    await harness.fixture.whenStable();
    harness.detectChanges();
  }

  // 直接打开申请网址，验证批次可从 URL 恢复。
  // Open the form URL directly to verify that the chosen batch can be restored from its URL.
  async function applicationForm() {
    const harness = await RouterTestingHarness.create();
    const page = await harness.navigateByUrl('/staff/apply-course/1/apply?batch=101', ApplyCourseComponent);
    await settle(harness);
    return {harness, page};
  }

  it('renders cards and pagination without any dialogs', async function () {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/staff/apply-course', ApplyCourseComponent);
    const cards = harness.routeNativeElement!.querySelectorAll('.course-card');
    expect(cards.length).toBe(3);
    expect(cards[0].textContent).toContain('125');
    expect(cards[0].textContent).not.toContain('From');
    expect(harness.routeNativeElement!.querySelector('dialog')).toBeNull();
    expect(harness.routeNativeElement!.querySelector('app-pagination')).not.toBeNull();
    expect(cards[0].querySelector('img')).not.toBeNull();
  });

  it('opens a detail URL and restores filters and sorting on Back', async function () {
    const harness = await RouterTestingHarness.create();
    const page = await harness.navigateByUrl('/staff/apply-course', ApplyCourseComponent);
    page.search.set('Java'); page.domainId.set('10'); page.categoryId.set('1');
    page.listSort.select('price'); page.listSort.reverse();
    await page.openDetails(page.visibleRows[0]); await settle(harness);
    expect(TestBed.inject(Router).url).toContain('/staff/apply-course/1?');
    expect(harness.routeNativeElement!.querySelector('dialog[open]')).toBeNull();
    expect(harness.routeNativeElement!.querySelector('h1')!.textContent).toContain('Java Basics');
    expect(harness.routeNativeElement!.textContent).toContain('Test Provider');
    harness.routeNativeElement!.querySelector<HTMLButtonElement>('.back-button')!.click();
    await settle(harness);
    const current = harness.routeDebugElement!.componentInstance as ApplyCourseComponent;
    expect(current.view()).toBe('catalogue');
    expect(current.search()).toBe('Java'); expect(current.domainId()).toBe('10');
    expect(current.categoryId()).toBe('1'); expect(current.listSort.key()).toBe('price');
    expect(current.listSort.direction()).toBe('descending');
    expect(applications.requests.length).toBe(0);
  });

  // 验证机构弹窗显示真实目录数据，关闭后不改变课程网址和评价页码。
  // Verify provider data and preserve the course URL and review page after closing the modal.
  it('opens provider details and closes without losing the course state', async function () {
    service.getCatalogue = function () { return of({...catalogue, providers: [{...catalogue.providers[0],
      contactEmail: 'training@example.com', contactPhone: '+65 6123 4567', website: 'https://example.com'}]}); };
    const harness = await RouterTestingHarness.create();
    const page = await harness.navigateByUrl('/staff/apply-course/1?search=Java', ApplyCourseComponent);
    await settle(harness);
    page.reviewPage.set(2);
    const url = TestBed.inject(Router).url;
    const dialog = harness.routeNativeElement!.querySelector<HTMLDialogElement>('dialog')!;
    dialog.showModal = function () { dialog.setAttribute('open', ''); };
    dialog.close = function () { dialog.removeAttribute('open'); dialog.dispatchEvent(new Event('close')); };
    harness.routeNativeElement!.querySelector<HTMLButtonElement>('.provider-link')!.click();
    await settle(harness);
    expect(dialog.open).toBe(true);
    expect(dialog.textContent).toContain('Test Provider');
    expect(dialog.textContent).toContain('training@example.com');
    expect(dialog.textContent).toContain('+65 6123 4567');
    expect(dialog.textContent).toContain('https://example.com');
    dialog.querySelector<HTMLButtonElement>('.provider-close')!.click();
    await settle(harness);
    expect(dialog.open).toBe(false);
    expect(page.providerDetails()).toBeNull();
    expect(page.reviewPage()).toBe(2);
    expect(page.details()!.course.courseId).toBe(1);
    expect(TestBed.inject(Router).url).toBe(url);
    expect(applications.requests).toEqual([]);
  });

  // 缺失联系信息显示占位文字；原生关闭事件也清理弹窗状态。
  // Show placeholders for missing contacts and clear state on native dialog close.
  it('handles missing provider contacts and native dismissal', async function () {
    const harness = await RouterTestingHarness.create();
    const page = await harness.navigateByUrl('/staff/apply-course/1', ApplyCourseComponent);
    await settle(harness);
    const dialog = harness.routeNativeElement!.querySelector<HTMLDialogElement>('dialog')!;
    dialog.showModal = function () { dialog.setAttribute('open', ''); };
    page.openProvider(20);
    await settle(harness);
    expect(dialog.querySelectorAll('dd').length).toBe(4);
    expect(dialog.textContent!.match(/Not provided/g)?.length).toBe(3);
    dialog.removeAttribute('open');
    dialog.dispatchEvent(new Event('close'));
    await settle(harness);
    expect(page.providerDetails()).toBeNull();
    page.openProvider(999);
    expect(dialog.open).toBe(false);
  });

  it('restores the second catalogue page after visiting details', async function () {
    service.getCatalogue = function () {return of({...catalogue, courses: Array.from({length: 12}, function (_, i) {
      return {...catalogue.courses[0], courseId: i + 1};
    })});};
    const harness = await RouterTestingHarness.create();
    const page = await harness.navigateByUrl('/staff/apply-course?page=2', ApplyCourseComponent);
    expect(page.visibleRows.length).toBe(3);
    await page.openDetails(page.visibleRows[0]); await settle(harness);
    harness.routeNativeElement!.querySelector<HTMLButtonElement>('.back-button')!.click(); await settle(harness);
    const current = harness.routeDebugElement!.componentInstance as ApplyCourseComponent;
    expect(current.currentPage).toBe(2); expect(current.visibleRows[0].course.courseId).toBe(10);
  });

  it('keeps the selected batch when moving to the form and back', async function () {
    const harness = await RouterTestingHarness.create();
    const detail = await harness.navigateByUrl('/staff/apply-course/1', ApplyCourseComponent);
    expect(harness.routeNativeElement!.querySelector('#application-batch')).toBeNull();
    expect(harness.routeNativeElement!.textContent).not.toContain('Batch Details');
    detail.applyFromDetails(); await settle(harness);
    expect(TestBed.inject(Router).url).toContain('/1/apply?');
    expect(TestBed.inject(Router).parseUrl(TestBed.inject(Router).url).queryParams['batch']).toBe('100');
    const form = harness.routeDebugElement!.componentInstance as ApplyCourseComponent;
    form.justification = 'Keep this reason'; form.dissemination = 'Keep coverage';
    form.selectBatch('101'); await settle(harness);
    expect(form.justification).toBe('Keep this reason'); expect(form.dissemination).toBe('Keep coverage');
    expect(form.selected()!.batch!.batchId).toBe(101);
    expect(harness.routeNativeElement!.textContent).toContain('19 Oct 2026');
    expect(harness.routeNativeElement!.textContent).toContain('3 / 20');
    expect(harness.routeNativeElement!.querySelector('textarea[required]')).not.toBeNull();
    expect(harness.routeNativeElement!.querySelector('dialog')).toBeNull();
    form.back(); await settle(harness);
    expect(TestBed.inject(Router).url).toContain('/1?');
    expect(TestBed.inject(Router).parseUrl(TestBed.inject(Router).url).queryParams['batch']).toBe('101');
    expect(applications.requests.length).toBe(0);
  });

  it('shows unavailable courses and never accepts unrelated batch IDs', async function () {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/staff/apply-course/999', ApplyCourseComponent);
    expect(harness.routeNativeElement!.textContent).toContain('Course unavailable');
    const page = await harness.navigateByUrl('/staff/apply-course/2/apply?batch=101', ApplyCourseComponent);
    expect(page.selected()!.batch).toBeNull(); expect(page.details()!.batch).toBeNull();
    expect(harness.routeNativeElement!.textContent).toContain('No batch has been selected');
    expect(harness.routeNativeElement!.querySelector<HTMLButtonElement>('button[type=submit]')!.disabled).toBe(true);
    expect(applications.requests.length).toBe(0);
  });

  it('shows courses without open batches but disables Apply', async function () {
    const harness = await RouterTestingHarness.create();
    const page = await harness.navigateByUrl('/staff/apply-course/3', ApplyCourseComponent);
    expect(harness.routeNativeElement!.textContent).toContain('No open batches');
    expect(harness.routeNativeElement!.querySelector<HTMLButtonElement>('.submit-button')!.disabled).toBe(true);
    page.applyFromDetails(); expect(applications.requests.length).toBe(0);
  });

  it('retries failed direct detail loading', async function () {
    service.fail = true;
    const harness = await RouterTestingHarness.create();
    const page = await harness.navigateByUrl('/staff/apply-course/1', ApplyCourseComponent);
    expect(harness.routeNativeElement!.querySelector('[role="alert"]')).not.toBeNull();
    service.fail = false; page.loadCourses(); await settle(harness);
    expect(page.details()!.course.courseId).toBe(1); expect(page.errorMessage()).toBe('');
  });

  it('rejects blank and overlong form fields without calling the API', async function () {
    const {page} = await applicationForm();
    page.justification = ' '; page.submitApplication();
    page.justification = 'x'.repeat(256); page.submitApplication();
    page.justification = 'Useful'; page.dissemination = 'x'.repeat(1001); page.submitApplication();
    expect(applications.requests.length).toBe(0); expect(page.submitError()).toContain('255');
  });

  it('submits once, blocks Back while pending and confirms server success', async function () {
    const {page, harness} = await applicationForm();
    const element = harness.routeNativeElement!;
    const reason = element.querySelector<HTMLTextAreaElement>('#application-reason')!;
    reason.value = '  Improve Java skills  '; reason.dispatchEvent(new Event('input'));
    const coverage = element.querySelector<HTMLTextAreaElement>('#application-dissemination')!;
    coverage.value = '  Team will cover support  '; coverage.dispatchEvent(new Event('input'));
    await settle(harness);
    element.querySelector('form')!.dispatchEvent(new Event('submit', {bubbles: true, cancelable: true}));
    page.submitApplication(); page.back(); await settle(harness);
    expect(applications.requests).toEqual([{batchId: 101, justification: 'Improve Java skills', dissemination: 'Team will cover support'}]);
    expect(page.submitting()).toBe(true);
    expect(element.querySelector<HTMLButtonElement>('.back-button')!.disabled).toBe(true);
    expect(page.successMessage()).toBe('');
    applications.response.next({applicationNumber: 'APP-000077', applicationId: 77, batchId: 101, applicationStatus: 'APPLIED'});
    await settle(harness);
    expect(page.submitting()).toBe(false); expect(page.selected()).toBeNull();
    expect(element.textContent).toContain('APP-000077'); expect(page.justification).toBe('');
    page.back(); await settle(harness);
    expect(harness.routeNativeElement!.querySelector<HTMLButtonElement>('.submit-button')!.disabled).toBe(false);
  });

  it('retains editable input after a business rejection', async function () {
    const {page} = await applicationForm();
    page.justification = 'Improve skills'; page.dissemination = ' '; page.submitApplication();
    expect(applications.requests[0].dissemination).toBeNull();
    applications.response.error(new HttpErrorResponse({status: 400, error: {message: 'Insufficient training days.'}}));
    expect(page.justification).toBe('Improve skills'); expect(page.selected()).not.toBeNull();
    expect(page.submitError()).toBe('Insufficient training days.');
    expect(page.canApply(page.selected()!)).toBe(true);
  });

  it('retains uncertain-outcome protection across routed pages', async function () {
    const {page, harness} = await applicationForm();
    page.justification = 'Improve skills'; page.submitApplication();
    applications.response.error(new HttpErrorResponse({status: 0}));
    page.submitApplication(); await settle(harness);
    expect(applications.requests.length).toBe(1); expect(page.submitError()).toContain('Check My Applications');
    page.back(); await settle(harness);
    expect(harness.routeNativeElement!.querySelector<HTMLButtonElement>('.submit-button')!.disabled).toBe(false);
    const reopened = await harness.navigateByUrl('/staff/apply-course/1/apply?batch=101', ApplyCourseComponent);
    expect(reopened.canApply(reopened.selected()!)).toBe(false);
  });

  it('blocks full batches even when entering the application URL directly', async function () {
    service.getCatalogue = function () {return of({...catalogue, batches: [{...catalogue.batches[0], enrolledCount: 20}]});};
    const harness = await RouterTestingHarness.create();
    const page = await harness.navigateByUrl('/staff/apply-course/1/apply?batch=100', ApplyCourseComponent);
    expect(page.canApply(page.selected()!)).toBe(false);
    expect(harness.routeNativeElement!.querySelector('#application-batch')).not.toBeNull();
    expect(harness.routeNativeElement!.querySelector<HTMLButtonElement>('button[type=submit]')!.disabled).toBe(true);
  });

  // 四条一页展示实名、星级和反馈；接口失败可重试且不会影响申请入口。
  // Show four named reviews per page with ratings and feedback; retry failures without blocking Apply.
  it('loads named reviews only in details and paginates four cards at a time', async function () {
    const all = [1, 2, 3, 4, 5].map(function (id) { return {employeeName: 'Learner ' + id, rating: id, feedback: 'Feedback ' + id, completedAt: '2026-10-01T10:00:00'}; });
    const getReviews = vi.spyOn(service, 'getReviews').mockImplementation(function (_, page) {
      return of({items: all.slice((page - 1) * 4, page * 4), totalItems: 5, page, pageSize: 4});
    });
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/staff/apply-course', ApplyCourseComponent);
    expect(getReviews).not.toHaveBeenCalled();
    const page = await harness.navigateByUrl('/staff/apply-course/1', ApplyCourseComponent); await settle(harness);
    expect(harness.routeNativeElement!.querySelectorAll('.review-card').length).toBe(4);
    expect(harness.routeNativeElement!.textContent).toContain('Learner 1');
    expect(harness.routeNativeElement!.textContent).toContain('Feedback 4');
    expect(harness.routeNativeElement!.querySelector('.course-reviews time')).toBeNull();
    expect(harness.routeNativeElement!.querySelectorAll('.review-card app-course-rating').length).toBe(4);
    harness.routeNativeElement!.querySelector<HTMLButtonElement>('[aria-label="Next page"]')!.click(); await settle(harness);
    expect(harness.routeNativeElement!.querySelectorAll('.review-card').length).toBe(1);
    expect(harness.routeNativeElement!.textContent).toContain('Learner 5');
    getReviews.mockReturnValueOnce(throwError(function () { return new Error('Offline'); }));
    page.loadReviews(1); await settle(harness); expect(page.reviewsError()).toContain('Unable to load');
    expect(harness.routeNativeElement!.querySelector<HTMLButtonElement>('.submit-button')!.disabled).toBe(false);
    page.loadReviews(1); await settle(harness); expect(page.reviewsError()).toBe('');
  });

  it('combines filters, sorts prices numerically and clamps invalid pages', async function () {
    const harness = await RouterTestingHarness.create();
    const page = await harness.navigateByUrl('/staff/apply-course?page=-5', ApplyCourseComponent);
    expect(page.currentPage).toBe(1);
    page.search.set('Java'); page.domainId.set('10'); page.categoryId.set('1');
    expect(page.visibleRows.length).toBe(1);
    page.clearFilters(); page.listSort.select('price');
    expect(page.visibleRows[0].course.courseId).toBe(2);
    page.listSort.reverse(); expect(page.visibleRows[0].course.courseId).toBe(3);
    page.search.set('CRS-000001'); expect(page.visibleRows.length).toBe(1);
    page.catalogue.set({...catalogue, domains: []}); expect(page.domainOptions[0].label).toBe('Domain #10');
  });
});
