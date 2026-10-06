import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';
import type { StaffDashboard, HomeHoliday } from '../models/staff-dashboard.model';

@Injectable({ providedIn: 'root' })
export class StaffDashboardService {
  // 使用已有的同源代理和登录会话访问个人数据。
  // Use the existing same-origin proxy and login session for personal data.
  constructor(private readonly http: HttpClient) {}

  // 后端根据会话确定员工，浏览器不传入员工 ID。
  // Let the backend identify the employee from the session rather than a browser-supplied ID.
  getDashboard(): Observable<StaffDashboard> {
    return this.http.get<StaffDashboard>(environment.apiBaseUrl + '/staff/dashboard');
  }

  // 按日历可见区间读取假期，包含跨月的连续假期。
  // Read holidays overlapping the visible calendar range, including multi-day holidays across months.
  getHolidays(start: string, end: string): Observable<HomeHoliday[]> {
    return this.http.get<HomeHoliday[]>(environment.apiBaseUrl + '/public-holidays', { params: { start, end } });
  }
}
