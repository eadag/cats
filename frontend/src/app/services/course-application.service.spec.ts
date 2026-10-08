import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { CourseApplicationService } from './course-application.service';
import { environment } from '../../environments/environment';

describe('Course application submission API', function () {
  // 使用 HTTP 测试后端校验实际 URL 和请求字段，不访问真实数据库。
  // Verify the real URL and request fields using the HTTP test backend without touching the database.
  it('posts batch and form text without trusting client identity or allowance', function () {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    const service = TestBed.inject(CourseApplicationService);
    const http = TestBed.inject(HttpTestingController);
    let id: number | undefined;
    service.submitApplication(101, 'Develop skills', null).subscribe(function (result) { id = result.applicationId; });
    const request = http.expectOne(environment.apiBaseUrl + '/course-applications');
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({ batchId: 101, justification: 'Develop skills', dissemination: null });
    request.flush({ applicationNumber: 'APP-' + String(77).padStart(6, '0'), applicationId: 77, batchId: 101, applicationStatus: 'APPLIED' }, { status: 201, statusText: 'Created' });
    expect(id).toBe(77); http.verify();
  });
});
