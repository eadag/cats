import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';
import type { MyProfile, ChangePasswordRequest } from '../models/profile.model';

@Injectable({ providedIn: 'root' })
export class ProfileService {
  // 复用当前会话识别本人，不接受前端传入员工 ID。
  // Identify the owner through the current session, without a client-supplied employee ID.
  constructor(private readonly http: HttpClient) {}

  // 从本人详情接口读取基本资料及额度，不查询其他员工资料。
  // Read profile and entitlement details from the owner-only endpoint, without querying other employees.
  getMyProfile(): Observable<MyProfile> {
    return this.http.get<MyProfile>(environment.apiBaseUrl + '/employees/me/details');
  }

  // 当前密码由服务器验证，新密码由服务器哈希保存；前端不比较哈希。
  // The server verifies the current password and hashes the new password; the frontend never compares hashes.
  changePassword(request: ChangePasswordRequest): Observable<void> {
    return this.http.post<void>(environment.apiBaseUrl + '/auth/change-password', request);
  }
}
