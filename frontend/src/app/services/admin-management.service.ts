import { PendingTasksService } from './pending-tasks.service';
import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, forkJoin, from, map, mergeMap, of, switchMap, toArray } from 'rxjs';
import { environment } from '../../environments/environment';
import type {
  CourseBatchResponse,
  CourseCatalogue,
  CourseCategoryResponse,
  CourseDomainResponse,
  CourseResponse,
  TrainingProviderResponse,
} from '../models/course.model';
import type { AdminEmployee } from '../models/admin-employee.model';
import type { CourseFeeClaim } from '../models/course-fee-claim.model';
import type { HomeHoliday } from '../models/staff-dashboard.model';
import type {
  AdminApplication,
  AdminTrainingData,
  ReferenceRecord,
} from '../models/admin-management.model';

@Injectable({ providedIn: 'root' })
export class AdminManagementService {
  private readonly api = environment.apiBaseUrl;
  // 复用真实会话，不接受前端声明的管理员身份。
  // Reuse the real session without accepting a client-claimed Admin identity.
  constructor(private readonly http: HttpClient, private readonly pendingTasks: PendingTasksService) {}
  // 基础资料列表包含停用项，以保留历史引用。
  // Include inactive reference records to preserve historical references.
  records(path: string): Observable<ReferenceRecord[]> {
    return this.http.get<ReferenceRecord[]>(this.api + path);
  }
  // 新增或更新一条资料，不将只读字段写回服务器。
  // Create or update one record without sending read-only fields back to the server.
  save(path: string, id: number | null, input: object): Observable<unknown> {
    return id == null
      ? this.http.post(this.api + path, input)
      : this.http.put(this.api + path + '/' + id, input);
  }
  // 明确执行启停、取消或初始化动作，读取操作不会产生写入。
  // Execute explicit activation, cancellation or initialization actions; reads never cause writes.
  action(path: string, body: object = {}): Observable<unknown> {
    const request = this.http.post(this.api + path, body);
    return path.startsWith('/course-fee-claims/') ? request.pipe(this.pendingTasks.refreshAfterSuccess()) : request;
  }
  // 删除仅用于允许删除的公共假期，历史保护由后端执行。
  // Delete only public holidays that the backend permits after its history checks.
  deleteHoliday(id: number): Observable<void> {
    return this.http.delete<void>(this.api + '/public-holidays/' + id);
  }
  // 加载完整目录和每门课的全部批次，限制请求并发，失败时不静默遗漏课程。
  // Load the full catalogue and all batches with bounded concurrency; never silently omit failed courses.
  catalogue(): Observable<CourseCatalogue> {
    const service = this;
    return forkJoin({
      courses: this.http.get<CourseResponse[]>(this.api + '/courses?includeInactive=true'),
      categories: this.http.get<CourseCategoryResponse[]>(this.api + '/course-categories'),
      domains: this.http.get<CourseDomainResponse[]>(
        this.api + '/course-domains?includeInactive=true',
      ),
      providers: this.http.get<TrainingProviderResponse[]>(
        this.api + '/training-providers?includeInactive=true',
      ),
    }).pipe(
      switchMap(function (data) {
        return from(data.courses).pipe(
          mergeMap(function (course) {
            return service.http.get<CourseBatchResponse[]>(
              service.api + '/courses/' + course.courseId + '/batches?includeClosed=true',
            );
          }, 4),
          toArray(),
          map(function (groups) {
            const batches: CourseBatchResponse[] = [];
            for (const group of groups) batches.push(...group);
            batches.sort(function (a, b) {
              return a.startDate.localeCompare(b.startDate) || a.batchId - b.batchId;
            });
            return { ...data, batches };
          }),
        );
      }),
    );
  }
  // 组合管理员记录页和日历所需真实数据，报销列表按需要加载。
  // Combine real data for Admin records and calendar views, loading claims only when needed.
  training(includeClaims = false): Observable<AdminTrainingData> {
    return forkJoin({
      catalogue: this.catalogue(),
      employees: this.http.get<AdminEmployee[]>(this.api + '/employees'),
      applications: this.http.get<AdminApplication[]>(this.api + '/course-applications'),
      claims: includeClaims
        ? this.http.get<CourseFeeClaim[]>(this.api + '/course-fee-claims')
        : of([] as CourseFeeClaim[]),
      holidays: this.http.get<HomeHoliday[]>(this.api + '/public-holidays'),
    });
  }
}
