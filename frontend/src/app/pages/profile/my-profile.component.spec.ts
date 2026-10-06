import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, Subject } from 'rxjs';
import { HttpErrorResponse } from '@angular/common/http';
import { MyProfileComponent } from './my-profile.component';
import { ProfileService } from '../../services/profile.service';
import type { ChangePasswordRequest } from '../../models/profile.model';

class ProfileStub {
  requests: ChangePasswordRequest[] = [];
  result = new Subject<void>();
  // 返回隔离的测试用户名，不涉及真实账号。
  // Return an isolated test username without accessing a real account.
  getMyProfile() { return of({ username: 'testuser' }); }
  // 延迟密码响应，以检查重复点击和失败处理。
  // Delay password responses to check duplicate clicks and failure handling.
  changePassword(request: ChangePasswordRequest) { this.requests.push(request); return this.result; }
}

describe('My Profile', function () {
  let service: ProfileStub;
  beforeEach(function () {
    service = new ProfileStub();
    TestBed.configureTestingModule({ imports: [MyProfileComponent], providers: [provideRouter([]), { provide: ProfileService, useValue: service }] });
  });
  it('shows the username and reveals English password inputs only after clicking Change Password', async function () {
    const fixture = TestBed.createComponent(MyProfileComponent); fixture.detectChanges(); await fixture.whenStable();
    const element: HTMLElement = fixture.nativeElement;
    expect(element.textContent).toContain('testuser'); expect(element.querySelector('input')).toBeNull();
    element.querySelector<HTMLButtonElement>('.account-row button')!.click(); fixture.detectChanges(); await fixture.whenStable();
    expect(element.querySelectorAll('input[type=password]').length).toBe(3);
    expect(element.textContent).toContain('Current password'); expect(element.textContent).toContain('Confirm new password');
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
