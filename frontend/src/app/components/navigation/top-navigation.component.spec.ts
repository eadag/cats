import { TestBed } from '@angular/core/testing';
import { NavigationEnd, provideRouter, Router } from '@angular/router';
import { DeferBlockState } from '@angular/core/testing';
import { of, Subject } from 'rxjs';
import { TopNavigationComponent } from './top-navigation.component';
import { AuthService } from '../../services/auth.service';
import { PendingTasksService, PendingTaskCounts, PendingWorkspace } from '../../services/pending-tasks.service';
import type { AuthSessionResponse } from '../../models/auth.model';

class PendingStub {
  readonly changes = new Subject<void>();
  readonly requests: { workspace: PendingWorkspace; response: Subject<PendingTaskCounts> }[] = [];
  // 用可控读取验证乱序响应与跨角色切换，不访问真实 API。
  // Control reads to verify out-of-order responses and workspace changes without real API access.
  load(workspace: PendingWorkspace) {
    const response = new Subject<PendingTaskCounts>();
    this.requests.push({ workspace, response });
    return response;
  }
}
const staff: AuthSessionResponse = { employeeId: 1, fullName: 'Test Staff', loginMode: 'STAFF', canApprove: false };

describe('Navigation pending badges', function () {
  let pending: PendingStub;
  beforeEach(function () {
    pending = new PendingStub();
    TestBed.configureTestingModule({ imports: [TopNavigationComponent], providers: [provideRouter([]),
      { provide: PendingTasksService, useValue: pending }, { provide: AuthService, useValue: { logout: function () { return of(null); } } }
    ] });
  });

  // 角标使用真实数量，零和未知时隐藏，完成通知后重新读取。
  // Show the real count, hide zero and unknown values, and re-read after completion notifications.
  it('shows staff completion tasks and removes the badge after successful processing', function () {
    const fixture = TestBed.createComponent(TopNavigationComponent);
    fixture.componentRef.setInput('session', staff); fixture.detectChanges();
    expect(pending.requests[0].workspace).toBe('STAFF');
    pending.requests[0].response.next({ '/staff/applications': 12 }); fixture.detectChanges();
    const link: HTMLAnchorElement = fixture.nativeElement.querySelector('a[href="/staff/applications"]');
    expect(link.querySelector('.pending-count')!.textContent).toBe('12');
    expect(link.querySelector('.pending-count')!.getAttribute('aria-label')).toBe('12 pending tasks');
    expect(fixture.nativeElement.querySelectorAll('.pending-count').length).toBe(1);
    pending.changes.next();
    expect(pending.requests.length).toBe(2);
    pending.requests[1].response.next({ '/staff/applications': 0 }); fixture.detectChanges();
    expect(link.querySelector('.pending-count')).toBeNull();
    pending.changes.next();
    pending.requests[2].response.next({ '/staff/applications': null }); fixture.detectChanges();
    expect(link.querySelector('.pending-count')).toBeNull();
  });

  // 切换经理视图时清空旧数字，晚到的员工响应不能覆盖团队数字。
  // Clear old counts on switching to Manager and prevent late Staff responses from replacing team counts.
  it('switches scopes and ignores stale responses without showing staff badges in manager navigation', function () {
    const fixture = TestBed.createComponent(TopNavigationComponent);
    fixture.componentRef.setInput('session', { ...staff, canApprove: true }); fixture.detectChanges();
    const oldRequest = pending.requests[0];
    const events = TestBed.inject(Router).events as Subject<unknown>;
    events.next(new NavigationEnd(1, '/staff/manager', '/staff/manager')); fixture.detectChanges();
    expect(pending.requests[1].workspace).toBe('MANAGER');
    expect(fixture.nativeElement.querySelectorAll('.pending-count').length).toBe(0);
    pending.requests[1].response.next({ '/staff/manager/application-approvals': 4, '/staff/manager/claim-approvals': 2 });
    oldRequest.response.next({ '/staff/applications': 99 }); fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('a[href="/staff/manager/application-approvals"] .pending-count').textContent).toBe('4');
    expect(fixture.nativeElement.querySelector('a[href="/staff/manager/claim-approvals"] .pending-count').textContent).toBe('2');
    expect(fixture.nativeElement.querySelector('a[href="/staff/applications"]')).toBeNull();
    events.next(new NavigationEnd(2, '/staff', '/staff')); fixture.detectChanges();
    expect(pending.requests[2].workspace).toBe('STAFF');
    expect(fixture.nativeElement.querySelectorAll('.pending-count').length).toBe(0);
  });

  // 管理入口只有 Claims 显示待付款数，其他只读列表不显示审批待办。
  // Only Claims shows awaiting-payment counts in Admin; read-only lists do not show review tasks.
  it('passes only the payment count to admin navigation', async function () {
    const fixture = TestBed.createComponent(TopNavigationComponent);
    fixture.componentRef.setInput('session', { ...staff, loginMode: 'ADMIN' }); fixture.detectChanges();
    expect(pending.requests[0].workspace).toBe('ADMIN');
    pending.requests[0].response.next({ '/admin/claims': 3 }); fixture.detectChanges();
    const blocks = await fixture.getDeferBlocks();
    await blocks[0].render(DeferBlockState.Complete); fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('a[href="/admin/claims"] .pending-count').textContent).toBe('3');
    expect(fixture.nativeElement.querySelectorAll('.pending-count').length).toBe(1);
  });

  // 销毁后停止刷新，避免旧会话继续读取或更新角标。
  // Stop refresh subscriptions after destruction so old sessions cannot keep reading or updating counts.
  it('unsubscribes on leaving the authenticated layout', function () {
    const fixture = TestBed.createComponent(TopNavigationComponent);
    fixture.componentRef.setInput('session', staff); fixture.detectChanges();
    fixture.destroy(); pending.changes.next();
    expect(pending.requests.length).toBe(1);
    expect(pending.requests[0].response.observed).toBe(false);
  });
});
