import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { AdminManagementService } from './admin-management.service';
import type { CourseCatalogue } from '../models/course.model';
describe('AdminManagementService', function () {
  let service: AdminManagementService;
  let http: HttpTestingController;
  beforeEach(function () {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(AdminManagementService);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(function () {
    http.verify();
  });
  // 空课程列表仍完成读取；不能因为没有批次就一直加载。
  // Empty catalogues still complete rather than waiting indefinitely for batches.
  it('completes an empty catalogue and includes inactive reference data', function () {
    let result: CourseCatalogue | undefined;
    service.catalogue().subscribe(function (data) {
      result = data;
    });
    http.expectOne('/api/courses?includeInactive=true').flush([]);
    http.expectOne('/api/course-categories').flush([]);
    http.expectOne('/api/course-domains?includeInactive=true').flush([]);
    http.expectOne('/api/training-providers?includeInactive=true').flush([]);
    expect(result?.batches).toEqual([]);
  });
  it('reports a failed batch read rather than dropping a course from the calendar', function () {
    let failed = false;
    service.catalogue().subscribe({
      error: function () {
        failed = true;
      },
    });
    http.expectOne('/api/courses?includeInactive=true').flush([{ courseId: 1 }]);
    http.expectOne('/api/course-categories').flush([]);
    http.expectOne('/api/course-domains?includeInactive=true').flush([]);
    http.expectOne('/api/training-providers?includeInactive=true').flush([]);
    http
      .expectOne('/api/courses/1/batches?includeClosed=true')
      .flush({}, { status: 500, statusText: 'Failed' });
    expect(failed).toBe(true);
  });
  it('creates and updates using separate endpoints without an implicit initialization', function () {
    service.save('/designations', null, { designationName: 'Professional' }).subscribe();
    const create = http.expectOne('/api/designations');
    expect(create.request.method).toBe('POST');
    create.flush({});
    service.save('/designations', 7, { annualEntitledDays: 10 }).subscribe();
    const update = http.expectOne('/api/designations/7');
    expect(update.request.method).toBe('PUT');
    expect(update.request.body).toEqual({ annualEntitledDays: 10 });
    update.flush({});
  });
});
