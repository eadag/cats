import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';
import type { ManagerDashboard } from '../models/manager-dashboard.model';
import type { HomeHoliday } from '../models/staff-dashboard.model';

@Injectable({ providedIn: 'root' })
export class ManagerDashboardService {
  // 复用同源 API 和登录会话，不接受浏览器指定的经理身份。
  // Reuse the same-origin API and session without accepting a browser-selected manager identity.
  constructor(private readonly http: HttpClient) {}

  // 读取当前经理直属团队的申请及待审批报销数量。
  // Read the current manager's direct-team applications and pending claim count.
  getDashboard(): Observable<ManagerDashboard> {
    return this.http.get<ManagerDashboard>(environment.apiBaseUrl + '/manager/dashboard');
  }

  // 按日历显示范围获取假期，包含跨月假期。
  // Load holidays overlapping the visible calendar range, including holidays spanning months.
  getHolidays(start: string, end: string): Observable<HomeHoliday[]> {
    return this.http.get<HomeHoliday[]>(environment.apiBaseUrl + '/public-holidays', { params: { start, end } });
  }
}
