import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { AdminEmployeeService } from './admin-employee.service';
import type { EmployeeDirectory } from '../models/admin-employee.model';

describe('AdminEmployeeService', function () {
  let service: AdminEmployeeService; let http: HttpTestingController;
  beforeEach(function () {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(AdminEmployeeService); http = TestBed.inject(HttpTestingController);
  });
  afterEach(function () { http.verify(); });
  it('distinguishes missing balances from unavailable balances and sorts out-of-order responses', function () {
    let result: EmployeeDirectory | undefined;
    service.load().subscribe(function (data) { result = data; });
    http.expectOne('/api/employees').flush([{ employeeId: 1 }, { employeeId: 2 }, { employeeId: 3 }]);
    http.expectOne('/api/designations').flush([]); http.expectOne('/api/roles').flush([]); http.expectOne('/api/employees/me').flush({ employeeId: 1 });
    http.expectOne('/api/training-balances/3').flush({}, { status: 500, statusText: 'Failed' });
    http.expectOne('/api/training-balances/2').flush({}, { status: 404, statusText: 'Missing' });
    http.expectOne('/api/training-balances/1').flush({ employeeNumber: 'EMP-' + String(1).padStart(6, '0'), employeeId: 1, remainingBalance: 100 });
    expect(result!.rows[0].balance?.remainingBalance).toBe(100);
    expect(result!.rows[1].balance).toBeNull(); expect(result!.rows[1].balanceFailed).toBe(false);
    expect(result!.rows[2].balanceFailed).toBe(true);
  });
  it('does not silently turn an expired session into missing balance', function () {
    let status = 0;
    service.balance(1).subscribe({ error: function (error) { status = error.status; } });
    http.expectOne('/api/training-balances/1').flush({}, { status: 401, statusText: 'Unauthorized' });
    expect(status).toBe(401);
  });
  it('loads hierarchy without requesting balances and updates only the selected reporting line', function () {
    service.employees().subscribe(); http.expectOne('/api/employees').flush([]);
    service.manager(4, 2).subscribe(); const request = http.expectOne('/api/employees/4/reporting-manager');
    expect(request.request.method).toBe('PUT'); expect(request.request.body).toEqual({ reportingManagerId: 2 }); request.flush(null);
  });
  it('sends replacement balances and uses a soft-deactivation endpoint', function () {
    service.adjust(4, 300, 2.5).subscribe();
    const balance = http.expectOne('/api/training-balances/4'); expect(balance.request.method).toBe('PUT');
    expect(balance.request.body).toEqual({ remainingBalance: 300, remainingDays: 2.5 }); balance.flush({});
    service.deactivate(4).subscribe(); const account = http.expectOne('/api/employees/4/deactivate'); expect(account.request.method).toBe('POST'); account.flush(null);
  });
});
