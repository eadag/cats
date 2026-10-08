import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { ManagerHomeComponent } from '../pages/manager/home/manager-home.component';
import { ManagerDashboardService } from './manager-dashboard.service';
import { environment } from '../../environments/environment';

// 使用真实 Angular 服务与页面，只替换 HTTP 传输以验证接口契约。
// Use the real Angular service and page, replacing only HTTP transport to verify the API contract.
describe('Manager dashboard HTTP integration', function () {
  let http: HttpTestingController;
  beforeEach(function () {
    TestBed.configureTestingModule({ imports: [ManagerHomeComponent], providers: [
      provideRouter([]), provideHttpClient(), provideHttpClientTesting()
    ] });
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(function () { http.verify(); });

  // 页面请求固定的会话接口，直接显示后端返回的团队记录与报销数量。
  // Request the session-scoped endpoint and render the returned team records and pending claim count.
  it('renders the manager API response with the existing holiday endpoint', async function () {
    const fixture = TestBed.createComponent(ManagerHomeComponent); const page = fixture.componentInstance;
    const request = http.expectOne(environment.apiBaseUrl + '/manager/dashboard');
    expect(request.request.method).toBe('GET'); expect(request.request.params.keys()).toEqual([]);
    request.flush({ fullName: 'Team Manager', pendingClaims: 2, applications: [
      { courseId: 1, courseCode: 'CRS-' + String(1).padStart(6, '0'), applicationNumber: 'APP-' + String(1).padStart(6, '0'), employeeNumber: 'EMP-' + String(10).padStart(6, '0'), applicationId: 1, employeeId: 10, employeeName: 'Direct Report', courseName: 'API Course', status: 'APPROVED',
        startDate: page.today, endDate: page.today, startTime: '09:00:00', duration: 1 },
      { courseId: 1, courseCode: 'CRS-' + String(1).padStart(6, '0'), applicationNumber: 'APP-' + String(2).padStart(6, '0'), employeeNumber: 'EMP-' + String(11).padStart(6, '0'), applicationId: 2, employeeId: 11, employeeName: 'Second Report', courseName: 'Pending Course', status: 'UPDATED',
        startDate: page.today, endDate: page.today, startTime: '13:00:00', duration: 0.5 }
    ] });
    const holidays = http.expectOne(function (request) { return request.url === environment.apiBaseUrl + '/public-holidays'; });
    expect(holidays.request.params.has('start')).toBe(true); expect(holidays.request.params.has('end')).toBe(true);
    holidays.flush([]); fixture.detectChanges(); await fixture.whenStable();
    const element: HTMLElement = fixture.nativeElement;
    expect(page.error()).toBe(''); expect(page.pendingApplications).toBe(1);
    expect(page.data()?.pendingClaims).toBe(2); expect(page.upcomingTraining.length).toBe(1);
    expect(element.querySelector('.upcoming-list')!.textContent).toContain('API Course');
    expect(element.textContent).toContain('Team'); expect(element.textContent).not.toContain('Unable to load');
  });

  // 认证失败不能伪装成空团队，重试成功后清除错误并展示真实零记录。
  // Do not disguise authentication failure as an empty team; a successful retry clears errors and shows genuine zero counts.
  it('recovers from a failed dashboard request without changing the endpoint', function () {
    const fixture = TestBed.createComponent(ManagerHomeComponent); const page = fixture.componentInstance;
    http.expectOne(environment.apiBaseUrl + '/manager/dashboard').flush({}, { status: 403, statusText: 'Forbidden' });
    http.expectOne(function (request) { return request.url === environment.apiBaseUrl + '/public-holidays'; }).flush([]);
    expect(page.data()).toBeNull(); expect(page.error()).toContain('Unable to load');
    page.loadDashboard();
    http.expectOne(environment.apiBaseUrl + '/manager/dashboard').flush({ fullName: 'Manager', pendingClaims: 0, applications: [] });
    expect(page.error()).toBe(''); expect(page.pendingApplications).toBe(0); expect(page.loading()).toBe(false);
    expect(TestBed.inject(ManagerDashboardService)).toBeTruthy();
  });
});
