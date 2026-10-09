import { ApplyCourseState } from './pages/staff/courses/apply-course-state';
import { MyProfileComponent } from './pages/profile/my-profile.component';
import { MyClaimsComponent } from './pages/staff/claims/my-claims.component';
import { SubmitClaimComponent } from './pages/staff/claims/submit-claim.component';
import { MyApplicationsComponent } from './pages/staff/applications/my-applications.component';
import { Routes, UrlSegment, UrlMatchResult } from '@angular/router';
import { StaffHomeComponent } from './pages/staff/home/staff-home.component';

import { LoginComponent } from './pages/auth/login.component';
import { MainLayoutComponent } from './layouts/main-layout.component';
import { authGuard } from './guards/auth.guard';
import { ApplyCourseComponent } from './pages/staff/courses/apply-course.component';
import { ManagerHomeComponent } from './pages/manager/home/manager-home.component';

// 只匹配两个合法登录地址，复用组件以保留滑动动画，不扩大受保护页面的访问范围。
// Match only the two valid login URLs and reuse the component for sliding, without widening access to protected pages.
export function matchLoginEntrance(segments: UrlSegment[]): UrlMatchResult | null {
  if (segments.length !== 2 || segments[1].path !== 'login'
      || (segments[0].path !== 'staff' && segments[0].path !== 'admin')) return null;
  return { consumed: segments, posParams: { loginEntrance: segments[0] } };
}

export const routes: Routes = [
  // 打开网站根地址时，进入 Staff 登录页面。
  // Redirect the root URL to the Staff login page.
  {
    path: '',
    redirectTo: 'staff/login',
    pathMatch: 'full',
  },

  // 登录组件通过参数区分 Staff 与 Admin；经理仍从 Staff 入口进入。
  // The login component reads the Staff/Admin parameter; managers still enter through Staff.
  {
    matcher: matchLoginEntrance,
    component: LoginComponent,
  },

  // Staff 和 Manager 登录后使用这个公共布局。
  // Use this shared layout after Staff or Manager login.
  {
    path: 'staff',
    component: MainLayoutComponent,
    canActivate: [authGuard],
    data: { loginMode: 'STAFF' },
    canActivateChild: [authGuard],
    children: [
      // Staff 首页显示剩余培训额度，经理切回 Staff 后也使用此页。
      // Show remaining allowance on Staff Home, including for managers switching back to Staff.
      { path: '', pathMatch: 'full', component: StaffHomeComponent },
      // 个人申请和课程历史使用独立路由，各自搜索、排序和分页。
      // Give applications and completed courses separate routes with search, sorting and pagination.
      { path: 'applications', component: MyApplicationsComponent },
      { path: 'course-history', component: MyApplicationsComponent, data: { applicationSection: 'history' } },
      // 通过真实接口提交报销金额与两份凭证。
      // Submit the claim amount and both supporting documents through the real API.
      { path: 'submit-claim', component: SubmitClaimComponent },
      // 待审批报销和只读历史在同一页面独立分页。
      // Paginate pending claims and read-only history independently on one page.
      { path: 'claims', component: MyClaimsComponent },
      // 显示本人用户名和修改密码入口。
      // Show the owner's username and password-change entry.
      { path: 'profile', component: MyProfileComponent },
      // 四个经理页面共用权限检查；刷新或直接输入网址同样验证真实角色。
      // Share permission checks across manager pages, including refreshes and direct URL visits.
      {
        path: 'manager',
        canActivate: [authGuard],
        data: { managerOnly: true },
        children: [
          { path: '', pathMatch: 'full', component: ManagerHomeComponent },
          // 进入审批页面时再加载其代码，避免增加所有用户的首屏下载量。
          // Load review-page code on demand instead of adding it to every user's initial download.
          { path: 'application-approvals', loadComponent: async function () {
            const page = await import('./pages/manager/application-approvals/application-approvals.component');
            return page.ApplicationApprovalsComponent;
          } },
          // 报销审批按需加载，保留现有经理权限守卫。
          // Load claim approvals on demand while retaining the existing manager guard.
          { path: 'claim-approvals', loadComponent: async function () {
            const page = await import('./pages/manager/claim-approvals/claim-approvals.component');
            return page.ClaimApprovalsComponent;
          } },
          // 只在进入团队培训页面时加载列表与详情代码。
          // Load team list and detail code only when entering Team Training.
          { path: 'team-training', loadComponent: async function () {
            const page = await import('./pages/manager/team-training/team-training.component');
            return page.TeamTrainingComponent;
          } },
          { path: 'profile', component: MyProfileComponent },
        ],
      },
      // 在公共布局的内容区域显示课程申请页面。
      // Display the course application page inside the shared layout.
      {
        path: 'apply-course',
        providers: [ApplyCourseState],
        children: [
          { path: '', pathMatch: 'full', component: ApplyCourseComponent },
          // 课程详情与申请表均为当前标签页内的独立页面，沿用 Staff 登录守卫。
          // Course details and the application form are separate same-tab pages protected by the Staff guard.
          { path: ':courseId/apply', component: ApplyCourseComponent, data: { applicationForm: true } },
          { path: ':courseId', component: ApplyCourseComponent },
        ],
      },
    ],
  },

  // Admin 登录后使用相同布局，由会话决定显示管理菜单。
  // Reuse the layout for Admin, with management menus determined by the session.
  {
    path: 'admin',
    component: MainLayoutComponent,
    canActivate: [authGuard],
    data: { loginMode: 'ADMIN' },
    canActivateChild: [authGuard],
    // 按需加载已完成的管理页面，各功能独立维护。
    // Load completed management pages on demand with independently maintained features.
    children: [
      // 管理首页独立按需加载，其余功能同样按需加载。
      // Load Admin Home on demand alongside other on-demand management pages.
      { path: '', pathMatch: 'full', loadComponent: async function () {
        const page = await import('./pages/admin/home/admin-home.component');
        return page.AdminHomeComponent;
      } },
      { path: 'employees', loadComponent: async function () {
        const page = await import('./pages/admin/employees/employees.component');
        return page.EmployeesComponent;
      } },
      // 组织图和汇报关系维护按需加载，复用已有 Admin 权限守卫。
      // Load hierarchy maintenance on demand with the existing Admin guard.
      { path: 'hierarchy', loadComponent: async function () {
        const page = await import('./pages/admin/hierarchy/approval-hierarchy.component');
        return page.ApprovalHierarchyComponent;
      } },
      { path: 'designations', data: { referenceKind: 'designations' }, loadComponent: async function () {
        const page = await import('./pages/admin/reference-data/reference-data.component'); return page.ReferenceDataComponent;
      } },
      { path: 'courses', loadComponent: async function () {
        const page = await import('./pages/admin/courses/admin-courses.component'); return page.AdminCoursesComponent;
      } },
      { path: 'categories', data: { referenceKind: 'domains' }, loadComponent: async function () {
        const page = await import('./pages/admin/reference-data/reference-data.component'); return page.ReferenceDataComponent;
      } },
      { path: 'providers', data: { referenceKind: 'providers' }, loadComponent: async function () {
        const page = await import('./pages/admin/reference-data/reference-data.component'); return page.ReferenceDataComponent;
      } },
      { path: 'public-holidays', data: { referenceKind: 'holidays' }, loadComponent: async function () {
        const page = await import('./pages/admin/reference-data/reference-data.component'); return page.ReferenceDataComponent;
      } },
      { path: 'applications', data: { recordsKind: 'applications' }, loadComponent: async function () {
        const page = await import('./pages/admin/records/admin-records.component'); return page.AdminRecordsComponent;
      } },
      { path: 'claims', data: { recordsKind: 'claims' }, loadComponent: async function () {
        const page = await import('./pages/admin/records/admin-records.component'); return page.AdminRecordsComponent;
      } },
      { path: 'calendar', loadComponent: async function () {
        const page = await import('./pages/admin/calendar/training-calendar.component'); return page.TrainingCalendarComponent;
      } },
      { path: 'profile', component: MyProfileComponent }
    ],
  },
];
