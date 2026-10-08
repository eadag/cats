import { PendingTasksService } from './pending-tasks.service';
import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { forkJoin, map, Observable } from 'rxjs';
import { TeamTrainingService } from './team-training.service';
import { environment } from '../../environments/environment';
import type { TeamApplication } from '../models/team-application.model';

@Injectable({ providedIn: 'root' })
export class ApplicationApprovalService {
  // 复用登录会话，由服务端确认当前经理及直属团队范围。
  // Reuse the login session so the server determines the manager and direct-team scope.
  constructor(private readonly http: HttpClient, private readonly pendingTasks: PendingTasksService, private readonly teamTraining: TeamTrainingService) {}

  // 获取包含课程名称和实际培训天数的直属团队记录，不从公开目录拼接历史。
  // Load direct-team records with course names and actual training days without reconstructing history from the public catalogue.
  getRecords(): Observable<TeamApplication[]> {
    // 复用直属团队接口获取已预占后的余额，不重复扣减本次课程的费用或天数。
    // Reuse direct-team balances after reservations without deducting this course's fee or days again.
    return forkJoin({
      records: this.http.get<TeamApplication[]>(environment.apiBaseUrl + '/course-applications/team/records'),
      team: this.teamTraining.getTeam()
    }).pipe(map(function (data): TeamApplication[] {
      const members = new Map(data.team.members.map(function (member) { return [member.employeeId, member] as const; }));
      return data.records.map(function (record) {
        const member = members.get(record.employeeId);
        return { ...record, remainingBudget: member?.remainingBudget ?? null, remainingDays: member?.remainingDays ?? null };
      });
    }));
  }

  // 复用已有审批接口并传入界面版本，不发送前端声称的审批人身份。
  // Reuse existing review endpoints with the displayed version and no browser-supplied reviewer identity.
  review(id: number, decision: 'approve' | 'reject', reviewComment: string, expectedVersion: number): Observable<unknown> {
    return this.http.post(environment.apiBaseUrl + '/course-applications/' + id + '/' + decision, { reviewComment, expectedVersion }).pipe(this.pendingTasks.refreshAfterSuccess());
  }
}
