import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';

import { environment } from '../../environments/environment';
import type {
  LoginRequest,
  LoginResponse,
  AuthSessionResponse
} from '../models/auth.model';

// 注册为整个应用可以注入使用的服务。
// Register a service that can be injected throughout the application.
@Injectable({
  providedIn: 'root'
})
export class AuthService {

  // 登录相关接口的基础地址，目前为 /api/auth。
  // Base URL for authentication endpoints, currently /api/auth.
  private readonly authUrl = environment.apiBaseUrl + '/auth';

  // 注入 Angular 的 HTTP 客户端，用于调用后端接口。
// Inject Angular's HTTP client to call backend endpoints.
  constructor(private readonly http: HttpClient) {}

  // 提交账号、密码和登录入口，由后端验证身份及入口资格。
  // Submit credentials and the login entrance for backend verification.
  login(request: LoginRequest): Observable<LoginResponse> {
    return this.http.post<LoginResponse>(
      this.authUrl + '/login',
      request
    );
  }

  // 请求后端销毁当前 Session，完成后才能通过另一入口重新登录。
  // Ask the backend to invalidate the session before signing in through another entrance.
  logout(): Observable<void> {
    return this.http.post<void>(
      this.authUrl + '/logout',
      {}
    );
  }

  // 查询当前会话信息，供页面恢复员工姓名、登录入口和审批菜单。
  // Retrieve the current session to restore the employee name, entrance and approval menu.
  getCurrentSession(): Observable<AuthSessionResponse> {
    return this.http.get<AuthSessionResponse>(
      this.authUrl + '/me'
    );
  }
}