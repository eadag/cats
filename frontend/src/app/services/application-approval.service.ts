import { PendingTasksService } from './pending-tasks.service';
import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';
import type { TeamApplication } from '../models/team-application.model';

@Injectable({ providedIn: 'root' })
export class ApplicationApprovalService {
  // 复用登录会话，由服务端确认当前经理及直属团队范围。
  // Reuse the login session so the server determines the manager and direct-team scope.
  constructor(private readonly http: HttpClient, private readonly pendingTasks: PendingTasksService) {}

  // 获取包含课程名称和实际培训天数的直属团队记录，不从公开目录拼接历史。
  // Load direct-team records with course names and actual training days without reconstructing history from the public catalogue.
  getRecords(): Observable<TeamApplication[]> {
    return this.http.get<TeamApplication[]>(environment.apiBaseUrl + '/course-applications/team/records');
  }

  // 复用已有审批接口并传入界面版本，不发送前端声称的审批人身份。
  // Reuse existing review endpoints with the displayed version and no browser-supplied reviewer identity.
  review(id: number, decision: 'approve' | 'reject', reviewComment: string, expectedVersion: number): Observable<unknown> {
    return this.http.post(environment.apiBaseUrl + '/course-applications/' + id + '/' + decision, { reviewComment, expectedVersion }).pipe(this.pendingTasks.refreshAfterSuccess());
  }
}
