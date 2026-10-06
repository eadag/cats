import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';
import type { AdminHome } from '../models/admin-home.model';

@Injectable({ providedIn: 'root' })
export class AdminHomeService {
  // 复用同源代理和真实登录会话，不发送前端声称的角色。
  // Reuse the same-origin proxy and real session without sending a client-claimed role.
  constructor(private readonly http: HttpClient) {}

  // 读取管理员首页汇总，权限由后端再次检查。
  // Read the Admin Home summary with access checked again by the backend.
  getHome(): Observable<AdminHome> { return this.http.get<AdminHome>(environment.apiBaseUrl + '/admin/home'); }
}
