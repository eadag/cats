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
        return of({});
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
    page.batchForm = { startDate: '2026-10-08', startTime: '09:00', duration: 0.5, courseFee: 0 };
    await page.saveBatch();
    expect(api.save).not.toHaveBeenCalled();
    expect(page.error()).toContain('Only Internal');
    catalogue.categories[0].categoryName = 'INTERNAL';
    await page.saveBatch();
    expect(api.save).toHaveBeenCalledWith('/courses/1/batches', null, {
      startDate: '2026-10-08',
      startTime: '09:00',
      duration: 0.5,
      courseFee: 0,
    });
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
