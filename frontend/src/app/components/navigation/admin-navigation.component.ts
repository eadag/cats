import { IconComponent } from '../icon/icon.component';
import { Component, ElementRef, HostListener, Input, signal } from '@angular/core';
import { NavigationEnd, Router, RouterLink, RouterLinkActive } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

import { PendingCountComponent } from './pending-count.component';

interface AdminNavigationLink {
  label: string;
  icon: string;
  path: string;
}
interface AdminNavigationItem extends AdminNavigationLink {
  children?: AdminNavigationLink[];
}

// 管理入口单独维护导航，避免影响 Staff 和 Manager 的菜单。
// Maintain navigation separately for Admin without changing Staff or Manager menus.
@Component({
  selector: 'app-admin-navigation',
  standalone: true,
  imports: [IconComponent, RouterLink, RouterLinkActive, PendingCountComponent],
  templateUrl: './admin-navigation.component.html',
  styleUrl: './admin-navigation.component.scss'
})
export class AdminNavigationComponent {
  @Input() pendingClaims: number | null | undefined = null;
  readonly openGroup = signal('');
  readonly dropdownTop = signal(0);
  readonly dropdownLeft = signal(0);
  readonly currentUrl = signal('');
  readonly items: AdminNavigationItem[] = [
    { label: 'Home', icon: 'home', path: '/admin' },
    { label: 'Courses', icon: 'book', path: 'catalogue', children: [
      { label: 'Manage Courses', icon: 'course', path: '/admin/courses' },
      { label: 'Manage Course Domains', icon: 'domain', path: '/admin/categories' },
      { label: 'Manage Training Providers', icon: 'provider', path: '/admin/providers' }
    ] },
    { label: 'People', icon: 'people', path: 'people', children: [
      { label: 'Manage Employees', icon: 'people', path: '/admin/employees' },
      { label: 'Manage Approval Hierarchy', icon: 'hierarchy', path: '/admin/hierarchy' },
      { label: 'Manage Designations', icon: 'designation', path: '/admin/designations' }
    ] },
    { label: 'Applications', icon: 'applications', path: '/admin/applications' },
    { label: 'Claims', icon: 'claim', path: '/admin/claims' },
    { label: 'Training Calendar', icon: 'calendar', path: '/admin/calendar' },
    { label: 'Public Holidays', icon: 'holiday', path: '/admin/public-holidays' }
  ];

  // 监听已完成的导航，关闭下拉框并同步当前分组的高亮。
  // Observe completed navigation to close dropdowns and update the active group.
  constructor(private readonly router: Router, private readonly host: ElementRef<HTMLElement>) {
    this.currentUrl.set(router.url);
    const navigation = this;
    router.events.pipe(takeUntilDestroyed()).subscribe({
      next(event): void {
        if (event instanceof NavigationEnd) {
          navigation.currentUrl.set(event.urlAfterRedirects);
          navigation.close();
        }
      }
    });
  }

  // 同一时刻只展开一组，再次点击当前分组即可收起。
  // Expand only one group at a time and collapse it when clicked again.
  toggle(group: string, trigger: HTMLButtonElement): void {
    if (this.openGroup() === group) { this.close(); return; }
    const bounds = trigger.getBoundingClientRect();
    const viewportWidth = this.host.nativeElement.ownerDocument.documentElement.clientWidth;
    const width = Math.min(280, viewportWidth - 24);
    this.dropdownTop.set(bounds.bottom + 6);
    this.dropdownLeft.set(Math.max(12, Math.min(bounds.left, viewportWidth - width - 12)));
    this.openGroup.set(group);
  }

  // 页面滚动或窗口缩放后关闭菜单，避免它与触发按钮错位。
  // Close on page scroll or resize so a fixed dropdown never drifts from its trigger.
  @HostListener('window:scroll')
  @HostListener('window:resize')
  onViewportChange(): void { this.close(); }

  // 统一关闭下拉框，供导航和外部点击复用。
  // Close the dropdown for navigation and outside-click handling.
  close(): void {
    this.openGroup.set('');
  }

  // 根据子页面网址高亮所属分组，支持刷新、返回和详情子路由。
  // Highlight the owning group from its child URL, including refreshes, history and detail routes.
  isActive(item: AdminNavigationItem): boolean {
    const path = this.currentUrl().split('?')[0].split('#')[0];
    for (const child of item.children ?? []) {
      if (path === child.path || path.startsWith(child.path + '/')) return true;
    }
    return false;
  }

  // 按 Escape 收起下拉框，并将键盘焦点交还给分组按钮。
  // Close the dropdown on Escape and return keyboard focus to its trigger.
  escape(event: Event, trigger: HTMLButtonElement): void {
    event.stopPropagation();
    this.close();
    trigger.focus();
  }

  // 点击导航之外的位置时收起分组，包括点击头像菜单。
  // Close the group when clicking outside navigation, including the account menu.
  @HostListener('document:click', ['$event'])
  onOutsideClick(event: MouseEvent): void {
    if (event.target instanceof Node && !this.host.nativeElement.contains(event.target)) this.close();
  }

  // 使用 Tab 离开整个导航时收起下拉框，保留组内键盘操作。
  // Close on Tab leaving navigation while retaining keyboard access within the group.
  @HostListener('focusout', ['$event'])
  onFocusOut(event: FocusEvent): void {
    if (!(event.relatedTarget instanceof Node) || !this.host.nativeElement.contains(event.relatedTarget)) this.close();
  }
}
