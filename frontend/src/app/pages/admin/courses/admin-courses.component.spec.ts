import { TestBed } from '@angular/core/testing';
import { HttpClient } from '@angular/common/http';
import { of, throwError } from 'rxjs';
import { AdminCoursesComponent } from './admin-courses.component';
import { AdminManagementService } from '../../../services/admin-management.service';
import type { CourseCatalogue } from '../../../models/course.model';
// 批次写入使用模拟请求，验证半天规则与历史保护。
// Mock batch writes to verify half-day rules and historical protection.
describe('Admin course batches', function () {
  it('validates shared duration on Course and omits it from batch writes', async function () {
    const catalogue = { courses: [{courseId: 1, courseName: 'Course', categoryId: 1, courseFee: 100, duration: 1}],
      categories: [{categoryId: 1, categoryName: 'EXTERNAL'}, {categoryId: 2, categoryName: 'INTERNAL'}], domains: [], providers: [], batches: [] } as unknown as CourseCatalogue;
    const api = { save: vi.fn(function () { return of({courseId: 1, batchSize: 20}); }), catalogue: vi.fn(function () { return of(catalogue); }) };
    const http = {get: vi.fn(function () { return of([]); })};
    const page = new AdminCoursesComponent(api as unknown as AdminManagementService, http as unknown as HttpClient);
    page.data.set(catalogue); page.editCourse(catalogue.courses[0]);
    for (const duration of [0, 0.5, 1.5, 2.5, 1.25, 367]) {
      page.courseForm.duration = duration; await page.saveCourse();
      expect(api.save).not.toHaveBeenCalled(); expect(page.error()).toContain('Duration');
    }
    page.courseForm.categoryId = 2;
    for (const duration of [0.5, 1.5, 2.5]) {
      page.courseForm.duration = duration; await page.saveCourse();
      expect(api.save).toHaveBeenLastCalledWith('/courses', 1, expect.objectContaining({duration, courseFee: 0}));
    }
    page.courseEditor.set(false); page.editBatch(); page.batchForm.startDate = '2026-11-02'; await page.saveBatch();
    expect(api.save).toHaveBeenLastCalledWith('/courses/1/batches', null, {startDate: '2026-11-02', startTime: '09:00', batchSize: 20});
  });
  // 旧服务返回200但缺少人数上限时，不能显示保存成功。
  // A successful HTTP response without capacity must not produce a saved confirmation.
  it('rejects an outdated success response that omits batch size', async function () {
    const api = { save: vi.fn(function () { return of({ batchId: 1 }); }) };
    const page = new AdminCoursesComponent(api as unknown as AdminManagementService, {} as HttpClient);
    page.data.set({ courses: [{ courseId: 1 }], categories: [], domains: [], providers: [], batches: [] } as unknown as CourseCatalogue);
    page.selectedId.set(1);
    page.editBatch();
    page.batchForm.startDate = '2026-11-02';
    await page.saveBatch();
    expect(page.error()).toContain('did not confirm the batch size');
    expect(page.notice()).toBe('');
    expect(page.batchEditor()).toBe(true);
    expect(page.busy()).toBe(false);
  });
  // 无效人数不能发出保存请求。
  // Invalid capacities must never send a save request.
  it('rejects missing, nonpositive and fractional capacities', async function () {
    const api = { save: vi.fn() };
    const page = new AdminCoursesComponent(api as unknown as AdminManagementService, {} as HttpClient);
    page.data.set({ courses: [{ courseId: 1 }], categories: [], domains: [], providers: [], batches: [] } as unknown as CourseCatalogue);
    page.selectedId.set(1);
    for (const capacity of [null, 0, -1, 1.5, 2147483648]) {
      page.batchForm.batchSize = capacity;
      await page.saveBatch();
      expect(page.error()).toContain('Maximum participants');
    }
    expect(api.save).not.toHaveBeenCalled();
  });
  // 不把多个批次的容量相加，以免误导为课程共有的名额。
  // Do not sum batch capacities into a misleading course-wide seat limit.
  it('shows a separate enrolled/maximum pair for each batch', function () {
    const page = new AdminCoursesComponent({} as AdminManagementService, {} as HttpClient);
    page.data.set({ courses: [], categories: [], domains: [], providers: [], batches: [
      { courseId: 1, batchSize: 20 }, { courseId: 1, batchSize: 30 },
      { courseId: 2, batchSize: 20 }, { courseId: 2, batchSize: 20 }
    ] } as unknown as CourseCatalogue);
    expect(page.batchSizeSummary(1)).toBe('0 / 20; 0 / 30');
    expect(page.batchSizeSummary(2)).toBe('0 / 20; 0 / 20');
    expect(page.batchSizeSummary(3)).toBe('—');
  });
  // 新建默认20，编辑保留已保存容量而不重置管理员的修改。
  // New batches default to 20; edits preserve saved capacities instead of resetting them.
  it('defaults creation to 20 and retains editable saved batch size', function () {
    const page = new AdminCoursesComponent({} as AdminManagementService, {} as HttpClient);
    page.editBatch();
    expect(page.batchForm.batchSize).toBe(20);
    page.editBatch({ batchId: 1, startDate: '2026-11-02', startTime: '09:00:00', duration: 1, courseFee: 100, batchSize: 30 } as import('../../../models/course.model').CourseBatchResponse);
    expect(page.batchForm.batchSize).toBe(30);
    page.batchForm.batchSize = 25;
    expect(page.batchForm.batchSize).toBe(25);
  });
  // 内部费用使用零值；保存分类后再编辑批次，切换到外部时恢复费用输入。
  // Internal fees use zero; batch edits follow saved categories and external courses allow fee input again.
  it('owns the shared price in the course form and never sends it in batch writes', async function () {
    const catalogue = { courses: [{ courseId: 1, categoryId: 1, courseName: 'Internal training', courseFee: 0, duration: 1 }], categories: [{ categoryId: 1, categoryName: 'INTERNAL' }, { categoryId: 2, categoryName: 'EXTERNAL' }], domains: [], providers: [], batches: [] } as unknown as CourseCatalogue;
    const api = { save: vi.fn(function () { return of({ batchSize: 20 }); }), catalogue: vi.fn(function () { return of(catalogue); }) };
    const http = { get: vi.fn(function () { return of([]); }) };
    const page = new AdminCoursesComponent(api as unknown as AdminManagementService, http as unknown as HttpClient);
    page.data.set(catalogue); page.editCourse(catalogue.courses[0]); page.editBatch();
    expect(page.internalCourse).toBe(true); expect(page.courseForm.courseFee).toBe(0);
    page.batchForm.startDate = '2026-11-02'; await page.saveBatch();
    expect(api.save.mock.calls[0]).toEqual(['/courses/1/batches', null, { startDate: '2026-11-02', startTime: '09:00', batchSize: 20 }]);
    page.courseForm.categoryId = 2; page.onCourseCategoryChange();
    expect(page.internalCourse).toBe(false);
    page.courseForm.courseFee = 150; expect(page.categoryChanged).toBe(true);
    page.courseForm.categoryId = 1; page.onCourseCategoryChange();
    expect(page.courseForm.courseFee).toBe(0);
  });
  it('counts only current applicants while retaining edit protection for rejected history', function () {
    const page = new AdminCoursesComponent({} as AdminManagementService, {} as HttpClient);
    page.applications.set([
      { batchId: 3, applicationStatus: 'REJECTED' },
      { batchId: 3, applicationStatus: 'APPROVED' },
    ] as unknown as Parameters<typeof page.applications.set>[0]);
    expect(page.applicants(3)).toBe(1);
    expect(page.hasHistory(3)).toBe(true);
    expect(page.hasHistory(4)).toBe(false);
  });
});

// 封面失败后重试必须更新原课程，避免创建重复课程。
// Retrying a failed cover upload must update the saved course instead of creating a duplicate.
describe('Admin course presentation', function () {
  it('retains the saved course ID and retries its failed cover upload', async function () {
    const catalogue = { courses: [], categories: [], domains: [], providers: [], batches: [] } as CourseCatalogue;
    const api = { save: vi.fn(function () { return of({ courseId: 71 }); }), catalogue: vi.fn(function () { return of(catalogue); }) };
    const http = { put: vi.fn().mockReturnValueOnce(throwError(function () { return new Error('Upload failed'); })).mockReturnValueOnce(of({})), get: vi.fn(function () { return of([]); }) };
    const page = new AdminCoursesComponent(api as unknown as AdminManagementService, http as unknown as HttpClient);
    page.editCourse();
    page.courseForm.courseFee = 100;
    page.imageFile = new File(['image'], 'cover.png', { type: 'image/png' });
    await page.saveCourse();
    expect(page.courseId).toBe(71);
    expect(page.selectedId()).toBe(71);
    expect(page.courseEditor()).toBe(true);
    expect(page.error()).toContain('Course details were saved');
    await page.saveCourse();
    expect(api.save).toHaveBeenLastCalledWith('/courses', 71, page.courseForm);
    expect(http.put).toHaveBeenCalledTimes(2);
    expect(page.courseEditor()).toBe(false);
    expect(page.notice()).toBe('Course saved.');
  });
});

// 实际渲染编辑表单，检查历史保护、字段移除和半天输入规则。
// Render the editor to verify historical protection, field removal and half-day input rules.
describe('Course duration and difficulty editor', function () {
  // 测试 DOM 不提供原生弹窗，使用最小替代保留打开和关闭行为。
  // Supply native dialog behavior missing from the test DOM.
  beforeEach(function () {
    HTMLDialogElement.prototype.showModal = function () { this.setAttribute('open', ''); };
    HTMLDialogElement.prototype.close = function () { this.removeAttribute('open'); };
  });
  it('edits category and duration without history and locks them when applications exist', async function () {
    const catalogue = { courses: [{ courseId: 1, courseCode: 'CRS-000001', courseName: 'Internal course',
      categoryId: 1, domainId: 1, providerId: 1, duration: 1.5, courseFee: 0, difficulty: 'BASIC', active: true }],
      categories: [{ categoryId: 1, categoryName: 'INTERNAL' }, { categoryId: 2, categoryName: 'EXTERNAL' }],
      domains: [], providers: [], batches: [{batchId: 3, courseId: 1, startDate: '2030-01-07', startTime: '09:00', duration: 1.5, courseFee: 0, batchSize: 20}] } as unknown as CourseCatalogue;
    const api = { catalogue: function () { return of(catalogue); } };
    const http = { get: function () { return of([]); } };
    TestBed.configureTestingModule({ imports: [AdminCoursesComponent], providers: [
      {provide: AdminManagementService, useValue: api}, {provide: HttpClient, useValue: http}
    ] });
    const fixture = TestBed.createComponent(AdminCoursesComponent);
    fixture.detectChanges(); await fixture.whenStable();
    const page = fixture.componentInstance;
    page.editCourse(catalogue.courses[0]); fixture.detectChanges(); await fixture.whenStable();
    const element: HTMLElement = fixture.nativeElement;
    const duration = element.querySelector<HTMLInputElement>('input[name="duration"]')!;
    const category = element.querySelector<HTMLSelectElement>('select[name="category"]')!;
    expect(element.textContent).not.toContain('Standard Training Days');
    expect(page.courseForm).not.toHaveProperty('standardTrainingDays');
    expect(duration.readOnly).toBe(false); expect(category.disabled).toBe(false);
    expect(duration.step).toBe('0.5'); expect(page.previewLevel).toBe(2);
    page.courseForm.categoryId = 2; page.onCourseCategoryChange(); fixture.detectChanges();
    expect(duration.step).toBe('1'); expect(page.previewLevel).toBeNull();
    page.courseForm.duration = 4; page.courseForm.difficulty = 'ADVANCED';
    expect(page.previewLevel).toBe(5);
    page.applications.set([{batchId: 3, applicationStatus: 'REJECTED'}] as unknown as Parameters<typeof page.applications.set>[0]);
    fixture.detectChanges(); await fixture.whenStable();
    expect(duration.readOnly).toBe(true); expect(category.disabled).toBe(true);
    page.closeCourse(); fixture.detectChanges();
  });
});
