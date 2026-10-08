import { PendingTasksService } from './pending-tasks.service';
import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { forkJoin, map, Observable } from 'rxjs';
import { environment } from '../../environments/environment';
import type { CourseFeeClaim, ClaimAttachment } from '../models/course-fee-claim.model';
import type { TeamApplication } from '../models/team-application.model';
import type { TeamClaim } from '../models/team-claim.model';

@Injectable({ providedIn: 'root' })
export class ClaimApprovalService {
  // 沿用服务端登录身份和现有接口，不由浏览器指定经理或员工范围。
  // Reuse session identity and existing endpoints without browser-selected manager or employee scopes.
  constructor(private readonly http: HttpClient, private readonly pendingTasks: PendingTasksService) {}

  // 合并两个已授权团队接口；详情缺失时明确报错，不能静默遗漏某笔报销。
  // Join authorized team endpoints and report missing details instead of silently omitting a claim.
  getRecords(): Observable<TeamClaim[]> {
    return forkJoin({ claims: this.http.get<CourseFeeClaim[]>(environment.apiBaseUrl + '/course-fee-claims/team'),
      applications: this.http.get<TeamApplication[]>(environment.apiBaseUrl + '/course-applications/team/records') }).pipe(
      map(function (data) {
        const applications = new Map<number, TeamApplication>();
        for (const item of data.applications) applications.set(item.applicationId, item);
        const result: TeamClaim[] = [];
        for (const claim of data.claims) {
          const application = applications.get(claim.applicationId);
          if (!application) throw new Error('Team details have changed. Reload the claim list.');
          const decision = claim.status === 'APPROVED' || claim.status === 'REIMBURSED' ? 'APPROVED' : claim.status === 'REJECTED' ? 'REJECTED' : null;
          result.push({ ...claim, application, decision });
        }
        return result;
      })
    );
  }

  // 打开窗口时重读报销版本及附件，后端提交时仍须再次检查版本。
  // Re-read the claim version and evidence on opening; the backend must still recheck the version on submission.
  getEvidence(claimId: number): Observable<{ claim: CourseFeeClaim; attachments: ClaimAttachment[] }> {
    return forkJoin({ claim: this.http.get<CourseFeeClaim>(environment.apiBaseUrl + '/course-fee-claims/' + claimId),
      attachments: this.http.get<ClaimAttachment[]>(environment.apiBaseUrl + '/course-fee-claims/' + claimId + '/attachments') });
  }

  // 下载仅通过受权限保护的附件接口，不暴露存储路径。
  // Download through the authorized attachment endpoint without exposing storage paths.
  download(attachmentId: number): Observable<Blob> {
    return this.http.get(environment.apiBaseUrl + '/claim-attachments/' + attachmentId + '/download', { responseType: 'blob' });
  }

  // 意见与显示版本一起提交；付款仍属于管理员职责。
  // Submit the comment with the displayed version; payment remains an administrator responsibility.
  review(claimId: number, decision: 'approve' | 'reject', reviewComment: string, expectedVersion: number): Observable<CourseFeeClaim> {
    return this.http.post<CourseFeeClaim>(environment.apiBaseUrl + '/course-fee-claims/' + claimId + '/' + decision, { reviewComment, expectedVersion }).pipe(this.pendingTasks.refreshAfterSuccess());
  }
}
