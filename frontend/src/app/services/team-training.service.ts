import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';
import type { TeamTrainingOverview, TeamTrainingDetail } from '../models/team-training.model';

@Injectable({ providedIn: 'root' })
export class TeamTrainingService {
  // 使用已有登录会话，经理身份和直属关系由服务端检查。
  // Reuse the existing session; the server checks manager identity and reporting relationships.
  constructor(private readonly http: HttpClient) {}

  // 读取全部直属成员，即使员工尚无课程或余额记录也保留在列表中。
  // Read every direct report, including employees without courses or allocated balances.
  getTeam(): Observable<TeamTrainingOverview> {
    return this.http.get<TeamTrainingOverview>(environment.apiBaseUrl + '/team-training');
  }

  // 员工 ID 只选择查询目标，不能替代后端的直属关系授权检查。
  // The employee ID selects a target but never replaces server-side reporting-scope authorization.
  getEmployee(employeeId: number): Observable<TeamTrainingDetail> {
    return this.http.get<TeamTrainingDetail>(environment.apiBaseUrl + '/team-training/' + employeeId);
  }
}
