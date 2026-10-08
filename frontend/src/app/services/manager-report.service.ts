import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { forkJoin, map, Observable } from 'rxjs';
import { environment } from '../../environments/environment';
import type { TeamTrainingOverview } from '../models/team-training.model';
import type { TeamApplication } from '../models/team-application.model';
import type { CourseFeeClaim } from '../models/course-fee-claim.model';

export interface ReportClaim extends CourseFeeClaim { application: TeamApplication; }
export interface ManagerReportData { team: TeamTrainingOverview; applications: TeamApplication[]; claims: ReportClaim[]; }

@Injectable({ providedIn: 'root' })
export class ManagerReportService {
  private readonly http = inject(HttpClient);

  // 只调用服务端限制直属团队的接口，经理身份来自登录会话。
  // Call only endpoints scoped to direct reports; manager identity comes from the session.
  load(): Observable<ManagerReportData> {
    const base = environment.apiBaseUrl;
    return forkJoin({
      team: this.http.get<TeamTrainingOverview>(base + '/team-training'),
      applications: this.http.get<TeamApplication[]>(base + '/course-applications/team/records'),
      claims: this.http.get<CourseFeeClaim[]>(base + '/course-fee-claims/team')
    }).pipe(map(function (data) {
      const members = new Set(data.team.members.map(function (member) { return member.employeeId; }));
      const applications = new Map<number, TeamApplication>();
      for (const application of data.applications) {
        if (!members.has(application.employeeId)) throw new Error('Team membership changed. Please refresh the reports.');
        applications.set(application.applicationId, application);
      }
      const claims: ReportClaim[] = [];
      for (const claim of data.claims) {
        const application = applications.get(claim.applicationId);
        if (!application) throw new Error('Team records changed. Please refresh the reports.');
        claims.push({ ...claim, application });
      }
      return { team: data.team, applications: data.applications, claims };
    }));
  }
}
