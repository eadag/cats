import { inject } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { Router } from '@angular/router';
import type {
  ActivatedRouteSnapshot,
  RouterStateSnapshot,
  UrlTree
} from '@angular/router';

import {
  Observable,
  catchError,
  map,
  of,
  throwError
} from 'rxjs';

import { AuthService } from '../services/auth.service';
import type { AuthSessionResponse } from '../models/auth.model';

// 进入受保护页面前，向后端确认当前登录会话是否有效。
// Confirm the current session with the backend before entering a protected page.
export function authGuard(
  route: ActivatedRouteSnapshot,
  state: RouterStateSnapshot
): Observable<boolean | UrlTree> {

  // 从 Angular 的依赖注入系统取得登录服务和路由器。
  // Obtain authentication and routing services through Angular dependency injection.
  const authService = inject(AuthService);
  const router = inject(Router);

  return authService.getCurrentSession().pipe(

    // 检查真实登录入口；经理页面必须具有后端确认的审批权限。
    // Verify the real login entrance and require server-confirmed approval permission for manager pages.
    map(function (session: AuthSessionResponse): boolean | UrlTree {
      const requestedMode = state.url.startsWith('/admin') ? 'ADMIN' : 'STAFF';
      if (session.loginMode !== requestedMode) {
        return router.createUrlTree([session.loginMode === 'ADMIN' ? '/admin' : '/staff']);
      }
      for (const segment of route.pathFromRoot) {
        if (segment.data['managerOnly'] && !session.canApprove) {
          return router.createUrlTree(['/staff']);
        }
      }
      return true;
    }),

    // 会话不存在或过期时，返回对应入口的登录页面。
    // Return to the appropriate login entrance when the session is missing or expired.
    catchError(function (
      error: HttpErrorResponse
    ): Observable<UrlTree> {

      if (error.status === 401) {
        const loginPath = state.url.startsWith('/admin')
          ? '/admin/login'
          : '/staff/login';

        return of(router.createUrlTree([loginPath]));
      }

      // 其他错误中止本次导航，保留错误供统一错误处理使用。
      // Other errors stop navigation and remain available to centralized error handling.
      return throwError(function () {
        return error;
      });
    })
  );
}