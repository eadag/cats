import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, Subject } from 'rxjs';
import { HttpErrorResponse } from '@angular/common/http';
import { MyProfileComponent } from './my-profile.component';
import { ProfileService } from '../../services/profile.service';
import type { MyProfile, ChangePasswordRequest } from '../../models/profile.model';

class ProfileStub {
  profile: MyProfile = { employeeId: 1, employeeNumber: 'EMP-' + String(1).padStart(6, '0'),
    username: 'testuser', fullName: 'Test Employee', email: 'test@example.com', jobTitle: 'Developer',
    designationName: 'Professional', reportingManagerName: 'Test Manager', annualBudget: 2000, annualTrainingDays: 10,
    allowance: { remainingBudget: 800, remainingDays: 6.5, totalBudget: 2000, totalDays: 10, designationName: 'Professional' }
  };
  requests: ChangePasswordRequest[] = [];
  result = new Subject<void>();
  // 返回隔离的测试用户名，不涉及真实账号。
  // Return an isolated test username without accessing a real account.
  getMyProfile() { return of(this.profile); }
  // 延迟密码响应，以检查重复点击和失败处理。
  // Delay password responses to check duplicate clicks and failure handling.
  changePassword(request: ChangePasswordRequest) { this.requests.push(request); return this.result; }
}

describe('My Profile', function () {
  let service: ProfileStub;
  beforeEach(function () {
    // 测试环境模拟原生弹窗状态，真实焦点行为另外在浏览器检查。
    // Simulate native dialog state in tests; verify real focus behavior in the browser.
    HTMLDialogElement.prototype.showModal = function () { this.setAttribute('open', ''); };
    HTMLDialogElement.prototype.close = function () { this.removeAttribute('open'); };
    service = new ProfileStub();
    TestBed.configureTestingModule({ imports: [MyProfileComponent], providers: [provideRouter([]), { provide: ProfileService, useValue: service }] });
  });
  it('shows the username and reveals English password inputs only after clicking Change Password', async function () {
    const fixture = TestBed.createComponent(MyProfileComponent); fixture.detectChanges(); await fixture.whenStable();
    const element: HTMLElement = fixture.nativeElement;
    expect(element.textContent).toContain('testuser'); expect(element.querySelector('input')).toBeNull();
    element.querySelector<HTMLButtonElement>('.account-row button')!.click(); fixture.detectChanges(); await fixture.whenStable();
    expect(element.querySelector('dialog[open]')).not.toBeNull();
    expect(element.querySelectorAll('dialog input[type=password]').length).toBe(3);
    expect(element.textContent).toContain('Current password'); expect(element.textContent).toContain('Confirm new password');
  });
  // 展示职位默认额度，不把余额或旧职位的额度当成默认值。
  // Show current designation entitlement rather than balances or an old designation allocation.
  it('shows personal details and current designation entitlement instead of remaining balances', async function () {
    service.profile.allowance!.totalBudget = 1500;
    service.profile.allowance!.totalDays = 8;
    const fixture = TestBed.createComponent(MyProfileComponent); fixture.detectChanges(); await fixture.whenStable();
    const element: HTMLElement = fixture.nativeElement;
    for (const text of ['Test Employee', 'test@example.com', 'Developer', 'Professional', 'Test Manager', '2,000']) {
      expect(element.textContent?.replaceAll(' ', '').replaceAll('\u00a0', '')).toContain(text.replaceAll(' ', ''));
    }
    expect(element.querySelectorAll('.ring').length).toBe(2);
    const cards = element.querySelectorAll('app-allowance-card');
    expect(cards[0].querySelector('.ring strong')?.textContent).toContain('2,000');
    expect(cards[1].querySelector('.ring strong')?.textContent).toBe('10');
    expect(element.textContent).not.toContain('Remaining');
    expect(element.textContent).not.toContain('Used / reserved');
    expect(element.querySelector('input')).toBeNull();
  });
  // 即使尚未初始化余额，仍可以展示职位的默认额度。
  // Designation entitlement remains visible before an employee balance is allocated.
  it('shows entitlement even without an assigned manager or allocated balance', async function () {
    service.profile = { ...service.profile, reportingManagerName: null, allowance: null };
    const fixture = TestBed.createComponent(MyProfileComponent); fixture.detectChanges(); await fixture.whenStable();
    const element: HTMLElement = fixture.nativeElement;
    expect(element.textContent).toContain('Not assigned');
    expect(element.textContent).toContain('Default Training Entitlement');
    expect(element.querySelector('.ring strong')?.textContent).toContain('2,000');
  });
  it('blocks Escape while saving and closes the modal after a successful response', function () {
    const fixture = TestBed.createComponent(MyProfileComponent); fixture.detectChanges();
    const page = fixture.componentInstance;
    page.startEditing(); fixture.detectChanges();
    page.currentPassword = 'Old123!'; page.newPassword = 'New123!'; page.confirmPassword = 'New123!';
    page.save(); fixture.detectChanges();
    const dialog: HTMLDialogElement = fixture.nativeElement.querySelector('dialog');
    const event = new Event('cancel', { cancelable: true }); dialog.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true); expect(page.editing()).toBe(true); expect(dialog.open).toBe(true);
    service.result.next(); fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('dialog')).toBeNull();
    expect(page.currentPassword + page.newPassword + page.confirmPassword).toBe('');
  });
  it('closes with Escape when idle and reopens with empty inputs', function () {
    const fixture = TestBed.createComponent(MyProfileComponent); fixture.detectChanges();
    const page = fixture.componentInstance; page.startEditing(); fixture.detectChanges();
    page.currentPassword = 'Old'; page.newPassword = 'New'; page.confirmPassword = 'New';
    fixture.nativeElement.querySelector('dialog').dispatchEvent(new Event('cancel', { cancelable: true }));
    fixture.detectChanges(); expect(fixture.nativeElement.querySelector('dialog')).toBeNull();
    page.startEditing(); fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('dialog[open]')).not.toBeNull();
    expect(page.currentPassword + page.newPassword + page.confirmPassword).toBe('');
    expect(service.requests.length).toBe(0);
  });
  it('rejects missing, mismatching, unchanged and oversized passwords before sending', function () {
    const page = TestBed.createComponent(MyProfileComponent).componentInstance; page.startEditing(); page.save();
    expect(page.message()).toContain('three');
    page.currentPassword = 'Old123!'; page.newPassword = 'New123!'; page.confirmPassword = 'Mismatch'; page.save();
    expect(page.message()).toContain('match');
    page.newPassword = page.currentPassword; page.confirmPassword = page.currentPassword; page.save();
    expect(page.message()).toContain('different');
    page.newPassword = '密'.repeat(25); page.confirmPassword = page.newPassword; page.save();
    expect(page.message()).toContain('72'); expect(service.requests.length).toBe(0);
  });
  it('preserves password whitespace, submits once and clears fields after confirmed success', function () {
    const page = TestBed.createComponent(MyProfileComponent).componentInstance; page.startEditing();
    page.currentPassword = '  Old123!  '; page.newPassword = '  New123!  '; page.confirmPassword = page.newPassword;
    page.save(); page.save(); page.cancel();
    expect(service.requests).toEqual([{ currentPassword: '  Old123!  ', newPassword: '  New123!  ', confirmPassword: '  New123!  ' }]);
    expect(page.busy()).toBe(true); expect(page.changed()).toBe(false);
    service.result.next(); expect(page.changed()).toBe(true); expect(page.editing()).toBe(false);
    expect(page.currentPassword).toBe(''); expect(page.newPassword).toBe(''); expect(page.confirmPassword).toBe('');
  });
  it('shows the current-password rejection without reporting success', function () {
    const page = TestBed.createComponent(MyProfileComponent).componentInstance; page.startEditing();
    page.currentPassword = 'Wrong123!'; page.newPassword = 'New123!'; page.confirmPassword = page.newPassword; page.save();
    service.result.error(new HttpErrorResponse({ status: 400, error: { message: 'Current password is incorrect.' } }));
    expect(page.changed()).toBe(false); expect(page.message()).toBe('Current password is incorrect.'); expect(page.busy()).toBe(false);
  });
  it('clears all three passwords on cancel without sending a request', function () {
    const page = TestBed.createComponent(MyProfileComponent).componentInstance; page.startEditing();
    page.currentPassword = 'Old'; page.newPassword = 'New'; page.confirmPassword = 'New'; page.cancel();
    expect(page.currentPassword + page.newPassword + page.confirmPassword).toBe(''); expect(page.editing()).toBe(false); expect(service.requests.length).toBe(0);
  });
});
