import { Injectable } from '@angular/core';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Observable, catchError, forkJoin, from, map, mergeMap, of, switchMap, throwError, toArray } from 'rxjs';
import { environment } from '../../environments/environment';
import type { AdminEmployee, CreateEmployeeInput, EmployeeDesignation, EmployeeDetailsInput, EmployeeDirectory, EmployeeRole, EmployeeRow, TrainingBalance } from '../models/admin-employee.model';

@Injectable({ providedIn: 'root' })
export class AdminEmployeeService {
  private readonly api = environment.apiBaseUrl;
  // 注入客户端，沿用已有 Session 和真实后台接口。
  // Inject the client and reuse the existing session and real endpoints.
  constructor(private readonly http: HttpClient) {}

  // 组织架构只需员工及汇报关系，不额外读取培训余额。
  // The organisation chart needs employees and reporting lines without extra balance requests.
  employees(): Observable<AdminEmployee[]> { return this.http.get<AdminEmployee[]>(this.api + '/employees'); }

  // 组合员工、职位和角色；余额请求最多四个并发，单个失败不冒充未初始化。
  // Combine employees, designations and roles; limit balance reads to four and preserve individual failures.
  load(): Observable<EmployeeDirectory> {
    const service = this;
    return forkJoin({ employees: this.http.get<AdminEmployee[]>(this.api + '/employees'),
      designations: this.http.get<EmployeeDesignation[]>(this.api + '/designations'),
      roles: this.http.get<EmployeeRole[]>(this.api + '/roles'),
      current: this.http.get<AdminEmployee>(this.api + '/employees/me') }).pipe(
      switchMap(function (data) {
        return from(data.employees).pipe(mergeMap(function (employee) {
          return service.balance(employee.employeeId).pipe(
            map(function (balance): EmployeeRow { return { employee, balance, balanceFailed: false }; }),
            catchError(function (error: HttpErrorResponse): Observable<EmployeeRow> {
              if (error.status === 401 || error.status === 403) return throwError(function () { return error; });
              return of({ employee, balance: null, balanceFailed: true });
            }));
        }, 4), toArray(), map(function (rows): EmployeeDirectory {
          rows.sort(function (a, b) { return a.employee.employeeId - b.employee.employeeId; });
          return { rows, designations: data.designations, roles: data.roles, currentId: data.current.employeeId };
        }));
      }));
  }
  // 只有 404 表示当前员工没有余额，其他错误继续上报。
  // Only a 404 means no balance exists for this employee; propagate other failures.
  balance(id: number): Observable<TrainingBalance | null> {
    return this.http.get<TrainingBalance>(this.api + '/training-balances/' + id).pipe(
      catchError(function (error: HttpErrorResponse) {
        if (error.status === 404) return of(null);
        return throwError(function () { return error; });
      }));
  }
  // 创建员工；密码仅随请求发送，由后端哈希处理。
  // Create an employee; send the password only in the request for server-side hashing.
  create(input: CreateEmployeeInput): Observable<AdminEmployee> { return this.http.post<AdminEmployee>(this.api + '/employees', input); }
  // 只更新个人资料，职位变化不会自动重置余额。
  // Update profile details only; changing designation does not reset the balance.
  update(id: number, input: EmployeeDetailsInput): Observable<AdminEmployee> { return this.http.put<AdminEmployee>(this.api + '/employees/' + id, input); }
  // 单独保存直属经理，后端负责循环关系和权限校验。
  // Save the reporting manager separately; the backend checks cycles and permissions.
  manager(id: number, reportingManagerId: number | null): Observable<void> { return this.http.put<void>(this.api + '/employees/' + id + '/reporting-manager', { reportingManagerId }); }
  // 分配或移除单个角色，让每次保存结果明确可见。
  // Assign or remove one role so each saved result is explicit.
  role(id: number, roleId: string, add: boolean): Observable<void> {
    const url = this.api + '/employees/' + id + '/roles/' + encodeURIComponent(roleId);
    return add ? this.http.put<void>(url, {}) : this.http.delete<void>(url);
  }
  // 停用账号并保留历史，不执行物理删除。
  // Deactivate the account while retaining history, without deleting the employee.
  deactivate(id: number): Observable<void> { return this.http.post<void>(this.api + '/employees/' + id + '/deactivate', {}); }
  // 仅创建缺失余额，已有记录由后端拒绝重复初始化。
  // Create missing balances only; the backend rejects repeated initialization.
  initialize(id: number): Observable<TrainingBalance> { return this.http.post<TrainingBalance>(this.api + '/training-balances/' + id, {}); }
  // 调整的是当前剩余额度，不是年度标准额度。
  // Adjust current remaining amounts, not annual standard entitlements.
  adjust(id: number, remainingBalance: number, remainingDays: number): Observable<TrainingBalance> {
    return this.http.put<TrainingBalance>(this.api + '/training-balances/' + id, { remainingBalance, remainingDays });
  }
}
