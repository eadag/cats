import { PendingTasksService } from './pending-tasks.service';
import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';
import type { PersonalApplication, ApplicationCompletion, ApplicationSubmission } from '../models/personal-application.model';

@Injectable({ providedIn: 'root' })
export class CourseApplicationService {
  // 复用登录会话，查询本人申请记录。
  // Reuse the login session to query the owner's application records.
  constructor(private readonly http: HttpClient, private readonly pendingTasks: PendingTasksService) {}

  // 只提交所选批次和填写内容，员工身份及额度扣减由后端决定。
  // Submit only the chosen batch and form text; the backend determines identity and allowance reservation.
  submitApplication(batchId: number, justification: string, dissemination: string | null): Observable<ApplicationSubmission> {
    return this.http.post<ApplicationSubmission>(environment.apiBaseUrl + '/course-applications',
      { batchId, justification, dissemination }).pipe(this.pendingTasks.refreshAfterSuccess());
  }

  // 读取真实课程详情，前端按独立页码展示两个列表。
  // Read real course details for display in two independently paged lists.
  getMyRecords(): Observable<{ records: PersonalApplication[] }> {
    return this.http.get<{ records: PersonalApplication[] }>(environment.apiBaseUrl + '/course-applications/me/records');
  }
  // 只修改申请理由和选填的工作交接内容，携带列表显示时的版本号。
  // Update only justification and optional work coverage, using the version displayed in the list.
  updateApplication(id: number, justification: string, dissemination: string | null, expectedVersion: number): Observable<unknown> {
    return this.http.put(environment.apiBaseUrl + '/course-applications/' + id,
      { justification, dissemination, expectedVersion }).pipe(this.pendingTasks.refreshAfterSuccess());
  }

  // 待审批使用撤回接口，已批准使用取消接口；两个接口均由后端返还原额度。
  // Withdraw pending requests and cancel approved requests; both endpoints restore the original allowance on the backend.
  withdrawApplication(id: number, expectedVersion: number, approved: boolean): Observable<unknown> {
    const action = approved ? '/cancel' : '/withdraw';
    return this.http.post(environment.apiBaseUrl + '/course-applications/' + id + action, { expectedVersion }).pipe(this.pendingTasks.refreshAfterSuccess());
  }

  // 提交必填培训反馈和当前版本；只有服务端确认后才进入课程历史。
  // Submit required training feedback and the current version; move into history only after server confirmation.
  completeApplication(id: number, experienceComments: string, satisfactionRating: number, expectedVersion: number): Observable<ApplicationCompletion> {
    return this.http.post<ApplicationCompletion>(environment.apiBaseUrl + '/course-applications/' + id + '/complete',
      { experienceComments, satisfactionRating, expectedVersion }).pipe(this.pendingTasks.refreshAfterSuccess());
  }

}
