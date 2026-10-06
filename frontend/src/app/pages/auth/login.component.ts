import { Component, OnInit, signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import {
  FormControl,
  FormGroup,
  ReactiveFormsModule,
  Validators
} from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';

import { AuthService } from '../../services/auth.service';
import type {
  LoginMode,
  LoginResponse
} from '../../models/auth.model';

// Staff 和 Admin 共用登录页面，经理也选择 Staff 入口。
// Staff and Admin share this login page; managers also choose Staff.
@Component({
  selector: 'app-login',
  standalone: true,
  imports: [ReactiveFormsModule],
  templateUrl: './login.component.html',
  styleUrl: './login.component.scss'
})
export class LoginComponent implements OnInit {

  // 保存表单输入，密码保持原样，不去除首尾空格。
  // Store form input and preserve the password without trimming whitespace.
  readonly loginForm = new FormGroup({
    username: new FormControl('', {
      nonNullable: true,
      validators: [
        Validators.required,
        Validators.maxLength(255)
      ]
    }),

    password: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required]
    }),

    loginMode: new FormControl<LoginMode>('STAFF', {
      nonNullable: true,
      validators: [Validators.required]
    })
  });

  // 保存提交状态和错误提示，状态变化时更新界面。
  // Store submission state and error messages and update the view when they change.
  readonly isSubmitting = signal(false);
  readonly errorMessage = signal('');

  // 注入登录服务、页面路由和当前入口的路由配置。
  // Inject authentication, navigation and the current entrance's route configuration.
  constructor(
    private readonly authService: AuthService,
    private readonly router: Router,
    private readonly route: ActivatedRoute
  ) {}

  // 从路由配置确定入口；后续路由表会为两个登录地址设置 loginMode。
  // Read the entrance from route data; the route table will assign loginMode to both login URLs.
  ngOnInit(): void {
    const mode = this.route.snapshot.data['loginMode'];

    this.loginForm.controls.loginMode.setValue(
      mode === 'ADMIN' ? 'ADMIN' : 'STAFF'
    );
  }

  // 登录前通过不同 URL 选择入口；提交过程中禁止重复切换。
  // Choose an entrance through its URL before login; prevent switching while submitting.
  selectLoginMode(mode: LoginMode): void {
    if (this.isSubmitting()) {
      return;
    }

    const path = mode === 'ADMIN'
      ? '/admin/login'
      : '/staff/login';

    void this.router.navigate([path]);
  }

  // 校验表单并订阅登录请求；后端确认成功后进入对应功能页面。
  // Validate the form and subscribe to login; navigate after the backend confirms success.
  onSubmit(username: string, password: string): void {
    if (this.isSubmitting()) {
      return;
    }

    this.errorMessage.set('');

    // 浏览器或密码管理器可能填入输入框但不触发 input 事件；提交前同步实际值。
    // Browsers or password managers may fill inputs without input events; synchronize actual values before submission.
    // 密码保持原样，登录入口仍由路由确定，后端继续验证账号和权限。
    // Preserve the password exactly; the route chooses the entrance and the backend still validates credentials and access.
    this.loginForm.patchValue({ username: username, password: password });

    if (this.loginForm.invalid) {
      this.loginForm.markAllAsTouched();
      return;
    }

    this.isSubmitting.set(true);

    const page = this;

    this.authService.login(this.loginForm.getRawValue()).subscribe({

      // 根据后端确认的入口跳转，经理与普通员工都进入 Staff 页面。
      // Navigate using the verified entrance; managers and ordinary staff both enter Staff.
      next(response: LoginResponse): void {
        page.isSubmitting.set(false);

        if (!response.valid || response.loginMode === null) {
          page.errorMessage.set('Unable to log in. Please try again.');
          return;
        }

        page.loginForm.controls.password.reset();

        const path = response.loginMode === 'ADMIN'
          ? '/admin'
          : '/staff';

        void page.router.navigate([path]);
      },

      // 登录失败时恢复按钮，并显示对应的英文提示。
      // Restore the button after failure and show the corresponding English message.
      error(error: HttpErrorResponse): void {
        page.isSubmitting.set(false);
        page.errorMessage.set(page.getLoginErrorMessage(error));
      }
    });
  }

  // 将后端或网络错误转换为用户能理解的提示。
  // Convert backend or network errors into user-facing messages.
  private getLoginErrorMessage(error: HttpErrorResponse): string {
    if (error.status === 0) {
      return 'Cannot connect to the server. Please try again.';
    }

    if (error.status === 400) {
      return 'Please check your login details and selected entrance.';
    }

    if (error.status === 401) {
      return 'Incorrect username or password.';
    }

    if (error.status === 403) {
      return 'Your account cannot use this login entrance.';
    }

    if (error.status === 409) {
      return 'Please log out before signing in again.';
    }

    return 'Login is temporarily unavailable. Please try again later.';
  }
}