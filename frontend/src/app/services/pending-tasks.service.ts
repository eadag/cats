import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { catchError, forkJoin, map, MonoTypeOperatorFunction, Observable, of, Subject, tap } from 'rxjs';
import { environment } from '../../environments/environment';

export type PendingWorkspace = 'STAFF' | 'MANAGER' | 'ADMIN';
export type PendingTaskCounts = Record<string, number | null>;

// 角标只统计当前工作视图的待办；未知数量使用 null，不伪装成零。
// Count tasks for the current workspace only; represent unavailable counts as null rather than zero.
@Injectable({ providedIn: 'root' })
export class PendingTasksService {
  private readonly changed = new Subject<void>();
  readonly changes = this.changed.asObservable();

  // 使用已有会话和只读接口，权限与团队范围由后端决定。
  // Use existing session-based read endpoints; the backend determines access and team scope.
  constructor(private readonly http: HttpClient) {}

  // 根据真实状态统计全部记录，不受列表搜索或当前页码影响。
  // Count all records using their real state, independently of list filters and pagination.
  load(workspace: PendingWorkspace): Observable<PendingTaskCounts> {
    if (workspace === 'STAFF') {
      return this.http.get<{ records: { canComplete: boolean }[] }>(environment.apiBaseUrl + '/course-applications/me/records').pipe(
        map(function (data): PendingTaskCounts {
          let count = 0;
          for (const record of data.records) if (record.canComplete) count++;
          return { '/staff/applications': count };
        }),
        catchError(function () { return of({ '/staff/applications': null }); })
      );
    }
    if (workspace === 'ADMIN') {
      return this.countStatuses('/course-fee-claims', 'status', ['APPROVED']).pipe(
        map(function (count): PendingTaskCounts { return { '/admin/claims': count }; })
      );
    }
    return forkJoin({
      applications: this.countStatuses('/course-applications/team/records', 'status', ['APPLIED', 'UPDATED']),
      claims: this.countStatuses('/course-fee-claims/team', 'status', ['SUBMITTED'])
    }).pipe(map(function (counts): PendingTaskCounts {
      return { '/staff/manager/application-approvals': counts.applications,
        '/staff/manager/claim-approvals': counts.claims };
    }));
  }

  // 每个接口独立处理读取失败，避免一处失败掩盖另一处可读取的待办。
  // Handle each read failure independently so one failed endpoint does not hide other available counts.
  private countStatuses(path: string, field: string, statuses: string[]): Observable<number | null> {
    return this.http.get<Record<string, unknown>[]>(environment.apiBaseUrl + path).pipe(
      map(function (records) {
        let count = 0;
        for (const record of records) if (statuses.includes(String(record[field]))) count++;
        return count;
      }),
      catchError(function () { return of(null); })
    );
  }

  // 写入成功后通知导航重读，不在浏览器中猜测加减，也不改变原接口的返回值。
  // Notify navigation after successful writes without guessing count changes or altering the original response.
  refreshAfterSuccess<T>(): MonoTypeOperatorFunction<T> {
    const service = this;
    return tap(function () { service.changed.next(); });
  }
}
