import { HttpClient } from '@angular/common/http';
import { of } from 'rxjs';
import { AdminCoursesComponent } from './admin-courses.component';
import { AdminManagementService } from '../../../services/admin-management.service';
import type { CourseCatalogue } from '../../../models/course.model';
// 批次写入使用模拟请求，验证半天规则与历史保护。
// Mock batch writes to verify half-day rules and historical protection.
describe('Admin course batches', function () {
  it('rejects external half-days and preserves the internal half-day API payload', async function () {
    const catalogue = {
      courses: [{ courseId: 1, categoryId: 1, courseName: 'Course' }],
      categories: [{ categoryId: 1, categoryName: 'EXTERNAL' }],
      domains: [],
      providers: [],
      batches: [],
    } as unknown as CourseCatalogue;
    const api = {
      save: vi.fn(function () {
        return of({ batchSize: 20 });
      }),
      catalogue: vi.fn(function () {
        return of(catalogue);
      }),
    };
    const http = {
      get: vi.fn(function () {
        return of([]);
      }),
    };
    const page = new AdminCoursesComponent(
      api as unknown as AdminManagementService,
      http as unknown as HttpClient,
    );
    page.data.set(catalogue);
    page.selectedId.set(1);
    page.batchForm = { startDate: '2026-10-08', startTime: '09:00', duration: 0.5, batchSize: 20, courseFee: 0 };
    await page.saveBatch();
    expect(api.save).not.toHaveBeenCalled();
    expect(page.error()).toContain('Only Internal');
    catalogue.categories[0].categoryName = 'INTERNAL';
    await page.saveBatch();
    expect(api.save).toHaveBeenCalledWith('/courses/1/batches', null, {
      startDate: '2026-10-08',
      startTime: '09:00',
      duration: 0.5,
      batchSize: 20, courseFee: 0,
    });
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
  it('fixes internal fees to zero and unlocks fees for other categories', async function () {
    const catalogue = { courses: [{ courseId: 1, categoryId: 1 }], categories: [{ categoryId: 1, categoryName: 'INTERNAL' }, { categoryId: 2, categoryName: 'EXTERNAL' }], domains: [], providers: [], batches: [] } as unknown as CourseCatalogue;
    const api = { save: vi.fn(function () { return of({ batchSize: 20 }); }), catalogue: vi.fn(function () { return of(catalogue); }) };
    const http = { get: vi.fn(function () { return of([]); }) };
    const page = new AdminCoursesComponent(api as unknown as AdminManagementService, http as unknown as HttpClient);
    page.data.set(catalogue); page.editCourse(catalogue.courses[0]); page.editBatch();
    expect(page.internalBatch).toBe(true); expect(page.batchForm.courseFee).toBe(0);
    page.batchForm.startDate = '2026-11-02'; page.batchForm.courseFee = 100;
    await page.saveBatch();
    expect(api.save.mock.calls[0]).toEqual(['/courses/1/batches', null, { startDate: '2026-11-02', startTime: '09:00', duration: 1, courseFee: 0, batchSize: 20 }]);
    page.courseForm.categoryId = 2; expect(page.categoryChanged).toBe(true);
    catalogue.courses[0].categoryId = 2; page.editCourse(catalogue.courses[0]); page.editBatch();
    expect(page.internalBatch).toBe(false); expect(page.categoryChanged).toBe(false);
    page.batchForm.courseFee = 150; await page.saveBatch();
    expect(api.save.mock.calls[1]).toEqual(['/courses/1/batches', null, { startDate: '', startTime: '09:00', duration: 1, courseFee: 150, batchSize: 20 }]);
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
