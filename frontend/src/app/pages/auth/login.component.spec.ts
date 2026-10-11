import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter, UrlSegment } from '@angular/router';
import { BehaviorSubject, Subject } from 'rxjs';
import { RouterTestingHarness } from '@angular/router/testing';
import { matchLoginEntrance } from '../../app.routes';
import { HttpErrorResponse } from '@angular/common/http';
import { LoginComponent } from './login.component';
import { AuthService } from '../../services/auth.service';
import type { LoginRequest, LoginResponse } from '../../models/auth.model';

class AuthStub {
  readonly requests: LoginRequest[] = [];
  readonly result = new Subject<LoginResponse>();
  // 记录模拟登录请求，避免测试使用真实凭据或访问数据库。
  // Record simulated login requests without real credentials or database access.
  login(request: LoginRequest) { this.requests.push(request); return this.result; }
}

describe('Login autofill', function () {
  let auth: AuthStub;
  let destinations: string[][];
  let entrance: BehaviorSubject<ReturnType<typeof convertToParamMap>>;
  beforeEach(function () {
    auth = new AuthStub();
    destinations = [];
    entrance = new BehaviorSubject(convertToParamMap({ loginEntrance: 'admin' }));
    TestBed.configureTestingModule({
      imports: [LoginComponent],
      providers: [
        { provide: AuthService, useValue: auth },
        { provide: ActivatedRoute, useValue: { paramMap: entrance } },
        { provide: Router, useValue: { navigate: function (commands: string[]) {
          destinations.push(commands); return Promise.resolve(true);
        } } }
      ]
    });
  });

  it('submits autofilled DOM values without input events, preserving password whitespace and Admin entrance', function () {
    const fixture = TestBed.createComponent(LoginComponent); fixture.detectChanges();
    const element: HTMLElement = fixture.nativeElement;
    element.querySelector<HTMLFormElement>('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    fixture.detectChanges();
    expect(element.textContent).toContain('Username is required.');
    element.querySelector<HTMLInputElement>('#username')!.value = 'autofill-user';
    element.querySelector<HTMLInputElement>('#password')!.value = '  Example password  ';
    expect(fixture.componentInstance.loginForm.controls.username.value).toBe('');
    element.querySelector<HTMLFormElement>('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    fixture.detectChanges();
    expect(auth.requests).toEqual([{ username: 'autofill-user', password: '  Example password  ', loginMode: 'ADMIN' }]);
    expect(element.textContent).not.toContain('Username is required.');
    auth.result.next({ valid: true, loginMode: 'ADMIN', canApprove: false, message: 'OK' });
    expect(destinations).toEqual([['/admin']]);
    expect(fixture.componentInstance.loginForm.controls.password.value).toBe('');
  });

  it('validates the visible empty fields rather than stale form values', function () {
    const fixture = TestBed.createComponent(LoginComponent); fixture.detectChanges();
    fixture.componentInstance.loginForm.patchValue({ username: 'old-user', password: 'old-password' });
    const element: HTMLElement = fixture.nativeElement;
    element.querySelector<HTMLInputElement>('#username')!.value = '';
    element.querySelector<HTMLInputElement>('#password')!.value = '';
    element.querySelector<HTMLFormElement>('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    fixture.detectChanges();
    expect(auth.requests.length).toBe(0);
    expect(element.textContent).toContain('Username is required.');
    expect(element.textContent).toContain('Password is required.');
  });

  it('sends one request while submitting and still shows backend access denial', function () {
    const fixture = TestBed.createComponent(LoginComponent); fixture.detectChanges();
    const page = fixture.componentInstance;
    page.onSubmit('test-user', 'example-password');
    page.onSubmit('test-user', 'example-password');
    expect(auth.requests.length).toBe(1);
    auth.result.error(new HttpErrorResponse({ status: 403 }));
    expect(page.errorMessage()).toBe('Your account cannot use this login entrance.');
    expect(page.credentialsRejected()).toBe(false);
    expect(page.isSubmitting()).toBe(false);
    expect(destinations.length).toBe(0);
  });
  // 两个入口显示停用提示，不跳转或触发密码错误摇头。
  // Both entrances show inactive-account feedback without navigation or the incorrect-password shake.
  for (const loginEntrance of ['staff', 'admin']) {
    it('shows inactive-account feedback for the ' + loginEntrance + ' entrance', function () {
      entrance.next(convertToParamMap({ loginEntrance }));
      const fixture = TestBed.createComponent(LoginComponent); fixture.detectChanges();
      const page = fixture.componentInstance;
      page.onSubmit('inactive-user', 'example-password');
      const message = 'Your account is inactive. Please contact your administrator.';
      auth.result.error(new HttpErrorResponse({ status: 403, error: { message } }));
      fixture.detectChanges();
      expect(page.errorMessage()).toBe(message);
      expect(fixture.nativeElement.querySelector('[role="alert"]').textContent).toContain(message);
      expect(page.credentialsRejected()).toBe(false);
      expect(page.isSubmitting()).toBe(false);
      expect(destinations.length).toBe(0);
    });
  }

  // 只有凭据错误触发摇头，切换入口后清除错误动作。
  // Shake only for credential errors and clear the reaction when switching entrances.
  it('shakes after rejected credentials and resets the reaction on entrance changes', function () {
    const fixture = TestBed.createComponent(LoginComponent); fixture.detectChanges();
    fixture.componentInstance.onSubmit('test-user', 'wrong-password');
    auth.result.error(new HttpErrorResponse({ status: 401 })); fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('app-login-robot').classList.contains('shaking')).toBe(true);
    expect(fixture.componentInstance.errorMessage()).toBe('Incorrect username or password.');
    entrance.next(convertToParamMap({ loginEntrance: 'staff' })); fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('app-login-robot').classList.contains('shaking')).toBe(false);
  });

  // 登录失败不能覆盖密码隐私状态，重新输入时仍须遮眼。
  // A failed login must never override privacy while the user retries password entry.
  it('keeps hidden-password privacy after failure, including refocus and reveal/hide', function () {
    const fixture = TestBed.createComponent(LoginComponent); fixture.detectChanges();
    const page = fixture.componentInstance;
    const element: HTMLElement = fixture.nativeElement;
    const password = element.querySelector<HTMLInputElement>('#password')!;
    const robot = element.querySelector('app-login-robot')!;
    password.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
    page.onSubmit('test-user', 'wrong-password');
    auth.result.error(new HttpErrorResponse({ status: 401 })); fixture.detectChanges();
    expect(page.credentialsRejected()).toBe(true);
    expect(robot.classList.contains('private')).toBe(true);
    expect(password.type).toBe('password');
    password.dispatchEvent(new FocusEvent('focusout', { bubbles: true })); fixture.detectChanges();
    password.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
    password.value = 'retry-password'; password.dispatchEvent(new Event('input', { bubbles: true }));
    fixture.detectChanges();
    expect(robot.classList.contains('private')).toBe(true);
    expect(element.querySelector('.robot-caption')!.textContent).toContain('No peeking!');
    page.togglePassword(); fixture.detectChanges();
    expect(robot.classList.contains('peeking')).toBe(true);
    page.togglePassword(); fixture.detectChanges();
    expect(robot.classList.contains('private')).toBe(true);
    expect(password.type).toBe('password');
  });

  // 显示密码必须保留输入内容，按钮不能触发表单提交。
  // Revealing a password preserves its value and must not submit the form.
  it('reveals and hides the same password and changes the robot privacy pose', function () {
    const fixture = TestBed.createComponent(LoginComponent); fixture.detectChanges();
    const element: HTMLElement = fixture.nativeElement;
    const password = element.querySelector<HTMLInputElement>('#password')!;
    password.value = '  example secret  ';
    password.dispatchEvent(new Event('input', { bubbles: true }));
    password.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
    fixture.detectChanges();
    expect(element.querySelector('app-login-robot')!.classList.contains('private')).toBe(true);
    element.querySelector<HTMLButtonElement>('.password-toggle')!.click(); fixture.detectChanges();
    expect(password.type).toBe('text');
    expect(password.value).toBe('  example secret  ');
    expect(element.querySelector('app-login-robot')!.classList.contains('peeking')).toBe(true);
    expect(element.querySelector('app-login-robot')!.classList.contains('peek-left')).toBe(true);
    expect(element.querySelector('.password-toggle')!.getAttribute('aria-label')).toBe('Hide password');
    element.querySelector<HTMLButtonElement>('.password-toggle')!.click(); fixture.detectChanges();
    expect(password.type).toBe('password');
    expect(auth.requests.length).toBe(0);
  });

  // 路由改变后清除敏感输入和旧错误，同时保持当前账号名称。
  // Clear sensitive input and stale errors on route changes while retaining the account name.
  it('resets password visibility and errors when browser navigation changes entrance', function () {
    const fixture = TestBed.createComponent(LoginComponent); fixture.detectChanges();
    const page = fixture.componentInstance;
    page.loginForm.patchValue({ username: 'same-user', password: 'secret' });
    page.showPassword.set(true); page.errorMessage.set('Previous error');
    entrance.next(convertToParamMap({ loginEntrance: 'staff' })); fixture.detectChanges();
    expect(page.mode()).toBe('STAFF');
    expect(fixture.nativeElement.querySelector('app-login-robot').classList.contains('peek-left')).toBe(false);
    expect(page.loginForm.getRawValue()).toEqual({ username: 'same-user', password: '', loginMode: 'STAFF' });
    expect(page.showPassword()).toBe(false);
    expect(page.errorMessage()).toBe('');
    expect(fixture.nativeElement.querySelectorAll('form').length).toBe(1);
  });

  // 请求尚未完成时不能改变目标入口或切换密码显示。
  // Prevent entrance and visibility changes while the login request is pending.
  it('blocks mode changes and duplicate submission while waiting for the server', function () {
    const fixture = TestBed.createComponent(LoginComponent); fixture.detectChanges();
    const page = fixture.componentInstance;
    page.onSubmit('example-user', 'example-password');
    page.selectLoginMode('STAFF'); page.togglePassword();
    expect(destinations).toEqual([]);
    expect(page.showPassword()).toBe(false);
  });

});


// 用真实路由验证两个入口复用实例，避免视觉切换时销毁组件。
// Use real routing to verify both entrances reuse the instance during visual transitions.
describe('Sliding login routing', function () {
  it('keeps one component across Staff and Admin URLs and submits the current entrance', async function () {
    const auth = new AuthStub();
    TestBed.configureTestingModule({ providers: [
      provideRouter([{ matcher: matchLoginEntrance, component: LoginComponent }]),
      { provide: AuthService, useValue: auth }
    ] });
    const harness = await RouterTestingHarness.create();
    const staff = await harness.navigateByUrl('/staff/login', LoginComponent);
    staff.loginForm.controls.username.setValue('example-user');
    const admin = await harness.navigateByUrl('/admin/login', LoginComponent);
    expect(admin).toBe(staff);
    expect(admin.mode()).toBe('ADMIN');
    expect(admin.loginForm.controls.username.value).toBe('example-user');
    admin.onSubmit('example-user', 'example-password');
    expect(auth.requests[0].loginMode).toBe('ADMIN');
  });

  it('does not match protected pages or arbitrary role names', function () {
    for (const path of ['staff', 'admin', 'staff/manager', 'manager/login', 'admin/login/extra']) {
      const segments = path.split('/').map(function (part) { return new UrlSegment(part, {}); });
      expect(matchLoginEntrance(segments)).toBeNull();
    }
  });
});
