import { RetryButtonComponent } from '../components/retry-button/retry-button.component';
import { Component, OnInit, signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import {
  ActivatedRoute,
  Router,
  RouterOutlet
} from '@angular/router';

import { AuthService } from '../services/auth.service';
import { TopNavigationComponent } from
  '../components/navigation/top-navigation.component';

import type { AuthSessionResponse } from '../models/auth.model';

// 为登录后的页面提供统一布局。
// Provide a shared layout for authenticated pages.
@Component({
  selector: 'app-main-layout',
  standalone: true,
  imports: [RetryButtonComponent, RouterOutlet, TopNavigationComponent],
  templateUrl: './main-layout.component.html'
})
export class MainLayoutComponent implements OnInit {

  // 保存后端返回的当前会话，加载完成前为空。
  // Store the current session returned by the backend, initially empty.
  readonly session = signal<AuthSessionResponse | null>(null);

  // 保存加载状态和错误提示。
  // Track loading state and error messages.
  readonly isLoading = signal(false);
  readonly errorMessage = signal('');

  // 注入认证服务、路由器和当前路由信息。
  // Inject the authentication service, router and current route.
  constructor(
    private readonly authService: AuthService,
    private readonly router: Router,
    private readonly route: ActivatedRoute
  ) {}

  // 组件初始化时查询当前登录信息。
  // Retrieve the current session when the component initializes.
  ngOnInit(): void {
    this.loadSession();
  }

  // 查询真实会话，并确认访问的页面与登录入口一致。
  // Retrieve the real session and match the page to the login entrance.
  loadSession(): void {
    if (this.isLoading()) {
      return;
    }

    this.isLoading.set(true);
    this.errorMessage.set('');
    this.session.set(null);

    const page = this;

    this.authService.getCurrentSession().subscribe({

      // 根据后端会话显示页面，不通过修改网址切换身份。
      // Display the page using the backend session without switching identity through the URL.
      next(response: AuthSessionResponse): void {
        page.isLoading.set(false);

        const requestedMode =
          page.route.snapshot.data['loginMode'];

        // 入口不匹配时返回当前会话所属的页面。
        // Redirect to the current session's entrance when the requested entrance differs.
        if (response.loginMode !== requestedMode) {
          const correctPath = response.loginMode === 'ADMIN'
            ? '/admin'
            : '/staff';

          void page.router.navigate(
            [correctPath],
            { replaceUrl: true }
          );

          return;
        }

        // 会话确认成功后，允许模板显示导航和内容区域。
        // Allow the template to display navigation and content after confirming the session.
        page.session.set(response);
      },

      // 会话失效时返回登录页，其他错误显示重试提示。
      // Return to login for an invalid session and show a retry message for other errors.
      error(error: HttpErrorResponse): void {
        page.isLoading.set(false);

        if (error.status === 401) {
          const loginPath =
            page.route.snapshot.data['loginMode'] === 'ADMIN'
              ? '/admin/login'
              : '/staff/login';

          void page.router.navigate(
            [loginPath],
            { replaceUrl: true }
          );

          return;
        }

        page.errorMessage.set(
          'Unable to load your session. Please try again.'
        );
      }
    });
  }
}