import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router } from '@angular/router';
import { Subject } from 'rxjs';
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
  beforeEach(function () {
    auth = new AuthStub();
    destinations = [];
    TestBed.configureTestingModule({
      imports: [LoginComponent],
      providers: [
        { provide: AuthService, useValue: auth },
        { provide: ActivatedRoute, useValue: { snapshot: { data: { loginMode: 'ADMIN' } } } },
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
    expect(page.isSubmitting()).toBe(false);
    expect(destinations.length).toBe(0);
  });
});
