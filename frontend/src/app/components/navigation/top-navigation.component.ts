import { Component, Input, signal } from '@angular/core';
import { NavigationEnd, Router, RouterLink, RouterLinkActive } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

import { AdminNavigationComponent } from './admin-navigation.component';

import { AuthService } from '../../services/auth.service';
import type { AuthSessionResponse } from '../../models/auth.model';

// 每个菜单项包含显示文字和页面地址。
// Each menu item contains a display label and a page URL.
interface NavigationItem {
  label: string;
  path: string;
}

// 提供顶部导航和账号菜单，不提供直接切换登录入口的功能。
// Provide top navigation and an account menu without directly switching login entrances.
@Component({
  selector: 'app-top-navigation',
  standalone: true,
  imports: [RouterLink, RouterLinkActive, AdminNavigationComponent],
  templateUrl: './top-navigation.component.html',
  styleUrl: './top-navigation.component.scss'
})
export class TopNavigationComponent {

  // 父组件必须传入从后端取得的当前会话信息。
  // The parent must supply the current session obtained from the backend.
  @Input({ required: true }) session!: AuthSessionResponse;

  // 保存账号菜单、退出进度和错误提示的界面状态。
  // Track the account menu, logout progress and error message.
  readonly accountMenuOpen = signal(false);
  readonly isLoggingOut = signal(false);
  readonly errorMessage = signal('');

  // 保存已完成导航的网址，使返回、前进和刷新后的角色显示保持一致。
  // Track the completed URL so role labels remain consistent with browser history and refreshes.
  readonly currentUrl = signal('');

  // 注入退出登录所需的服务和页面路由。
  // Inject the authentication service and router needed for logout.
  constructor(
    private readonly authService: AuthService,
    private readonly router: Router
  ) {
    this.currentUrl.set(this.router.url);
    const page = this;
    this.router.events.pipe(takeUntilDestroyed()).subscribe({
      // 导航成功后才更新当前视图，不提前显示未获准进入的菜单。
      // Update the workspace only after successful navigation, never before access is granted.
      next(event): void {
        if (event instanceof NavigationEnd) page.currentUrl.set(event.urlAfterRedirects);
      }
    });
  }

  // 根据当前入口确定品牌按钮和首页菜单的地址。
  // Determine the brand link and home URL from the current entrance.
  get homePath(): string {
    if (this.session.loginMode === 'ADMIN') return '/admin';
    return this.isManagerView ? '/staff/manager' : '/staff';
  }

  // 个人资料页沿用当前入口，不切换登录身份。
  // Keep the profile page within the current entrance without switching identity.
  get profilePath(): string {
    if (this.session.loginMode === 'ADMIN') return '/admin/profile';
    return this.isManagerView ? '/staff/manager/profile' : '/staff/profile';
  }

  // 为没有切换器的账号显示当前角色名称。
  // Display the current role label for accounts without a workspace switch.
  get roleLabel(): string {
    if (this.session.loginMode === 'ADMIN') {
      return 'Admin';
    }

    return this.isManagerView ? 'Manager' : 'Staff';
  }

  // 只有后端确认具有审批权限的 Staff 入口用户可以切换工作视图。
  // Only users with server-confirmed approval permission in the Staff entrance can switch views.
  get canSwitchRole(): boolean {
    return this.session.loginMode === 'STAFF' && this.session.canApprove;
  }

  // 根据当前网址恢复工作视图，刷新或浏览器返回时菜单仍保持一致。
  // Derive the view from the URL so refresh and browser history keep menus consistent.
  get isManagerView(): boolean {
    const path = this.currentUrl().split('?')[0].split('#')[0];
    return this.canSwitchRole && (path === '/staff/manager' || path.startsWith('/staff/manager/'));
  }

  readonly isSwitchingRole = signal(false);

  // 切换工作视图并进入相应首页，不修改数据库角色或切换 Admin 登录入口。
  // Switch to the selected workspace home without changing database roles or the Admin entrance.
  async switchRole(value: string): Promise<void> {
    if (!this.canSwitchRole || this.isSwitchingRole() || this.isLoggingOut()) return;
    if (value !== 'STAFF' && value !== 'MANAGER') return;
    // 点击已选中的视图时保留当前页面，不重新跳回首页。
    // Keep the current page when clicking the already-selected workspace.
    if ((value === 'MANAGER') === this.isManagerView) return;
    this.closeAccountMenu();
    this.errorMessage.set('');
    this.isSwitchingRole.set(true);
    try {
      const destination = value === 'MANAGER' ? '/staff/manager' : '/staff';
      const navigated = await this.router.navigate([destination]);
      if (!navigated) this.errorMessage.set('Unable to switch workspace. Please try again.');
    } catch {
      this.errorMessage.set('Unable to switch workspace. Please try again.');
    } finally {
      this.isSwitchingRole.set(false);
    }
  }

  // 从姓名提取首尾单词的首字母，作为圆形头像中的文字。
  // Use the first letters of the first and last name words for the circular avatar.
  get initials(): string {
    const name = this.session.fullName.trim();

    if (name.length === 0) {
      return 'U';
    }

    const words = name.split(/\s+/);
    let result = words[0].charAt(0);

    if (words.length > 1) {
      result += words[words.length - 1].charAt(0);
    }

    return result.toUpperCase();
  }

  // 根据当前工作视图生成菜单，个人培训与经理审批分开显示。
  // Build separate personal-training and manager-approval menus for the current workspace.
  get menuItems(): NavigationItem[] {
    if (this.session.loginMode === 'ADMIN') return [];

    if (this.isManagerView) {
      return [
        { label: 'Home', path: '/staff/manager' },
        { label: 'Application Approvals', path: '/staff/manager/application-approvals' },
        { label: 'Claim Approvals', path: '/staff/manager/claim-approvals' },
        { label: 'Team Training', path: '/staff/manager/team-training' }
      ];
    }

    return [
      { label: 'Home', path: '/staff' },
      { label: 'Apply Course', path: '/staff/apply-course' },
      { label: 'My Applications', path: '/staff/applications' },
      { label: 'Submit Claim', path: '/staff/submit-claim' },
      { label: 'My Claims', path: '/staff/claims' }
    ];
  }

  // 点击圆形头像时打开或关闭账号菜单。
  // Open or close the account menu when the avatar is clicked.
  toggleAccountMenu(): void {
    if (this.isLoggingOut()) {
      return;
    }

    this.accountMenuOpen.set(!this.accountMenuOpen());
  }

  // 点击菜单链接或按 Escape 时关闭账号菜单。
  // Close the account menu when a menu link is clicked or Escape is pressed.
  closeAccountMenu(): void {
    this.accountMenuOpen.set(false);
  }

  // 后端确认 Session 已销毁后返回登录页，用户才能选择另一个入口。
  // Return to login only after the backend invalidates the session so the user can choose another entrance.
  logout(): void {
    if (this.isLoggingOut()) {
      return;
    }

    this.isLoggingOut.set(true);
    this.errorMessage.set('');

    const loginPath = this.session.loginMode === 'ADMIN' ? '/admin/login' : '/staff/login';
    const page = this;

    this.authService.logout().subscribe({

      // 成功退出后关闭菜单，并返回原入口的登录页面。
      // Close the menu after logout and return to the original entrance's login page.
      next(): void {
        page.isLoggingOut.set(false);
        page.closeAccountMenu();

        void page.router.navigate([loginPath]);
      },

      // 退出失败时保留当前页面并允许重试。
      // Stay on the current page and allow retry when logout fails.
      error(): void {
        page.isLoggingOut.set(false);
        page.errorMessage.set('Unable to sign out. Please try again.');
      }
    });
  }
}