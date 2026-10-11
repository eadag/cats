import { ValidateFormDirective, ValidationFieldDirective } from '../../directives/validate-form.directive';
import { IconComponent } from '../../components/icon/icon.component';
import { BrandComponent } from '../../components/brand/brand.component';
import { Component, DestroyRef, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { LoginRobotComponent } from '../../components/auth/login-robot.component';
import type { ParamMap } from '@angular/router';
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
  imports: [ValidateFormDirective, ValidationFieldDirective, IconComponent, BrandComponent, ReactiveFormsModule, LoginRobotComponent],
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
  // 只有凭据错误时摇头，网络或权限错误仍使用普通提示。
  // Shake only for rejected credentials; network and access errors retain their normal feedback.
  readonly credentialsRejected = signal(false);
  readonly mode = signal<LoginMode>('STAFF');
  readonly showPassword = signal(false);
  readonly passwordFocused = signal(false);
  readonly usernameFocused = signal(false);

  // 注入登录服务、页面路由和当前入口的路由配置。
  // Inject authentication, navigation and the current entrance's route configuration.
  constructor(
    private readonly authService: AuthService,
    private readonly router: Router,
    private readonly route: ActivatedRoute,
    private readonly destroyRef: DestroyRef
  ) {}

  // 两个登录地址共用同一路由定义，切换时保留组件，让面板平滑移动。
  // Share one route definition between both URLs so the component survives panel transitions.
  ngOnInit(): void {
    const page = this;
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(function (params: ParamMap) {
      const mode: LoginMode = params.get('loginEntrance') === 'admin' ? 'ADMIN' : 'STAFF';
      page.mode.set(mode);
      page.loginForm.controls.loginMode.setValue(mode);
      // 入口切换或浏览器后退时清除旧密码和错误，保留用户名方便使用。
      // Clear the previous password and error on entrance changes or browser navigation, retaining the username.
      page.loginForm.controls.password.reset();
      page.showPassword.set(false);
      page.passwordFocused.set(false);
      page.errorMessage.set('');
      page.credentialsRejected.set(false);
    });
  }

  // 切换 URL 而不创建第二份表单；提交中禁止切换，权限仍由后端核验。
  // Change the URL without duplicating the form; block changes during submission and keep server-side access checks.
  selectLoginMode(mode: LoginMode): void {
    if (this.isSubmitting() || mode === this.mode()) return;
    void this.router.navigate([mode === 'ADMIN' ? '/admin/login' : '/staff/login']);
  }

  // 为键盘提供与鼠标一致的左右入口切换。
  // Offer the same left/right entrance selection to keyboard users.
  onModeKeydown(event: KeyboardEvent): void {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    this.selectLoginMode(event.key === 'ArrowRight' ? 'ADMIN' : 'STAFF');
  }

  // 仅切换输入框的显示类型，不更改密码内容，也不把密码交给机器人。
  // Change only the input display type, without changing the password or sharing it with the robot.
  togglePassword(): void {
    if (!this.isSubmitting()) this.showPassword.update(function (visible) { return !visible; });
  }

  // 在密码框与显示按钮之间移动焦点时保持遮眼状态，离开整个区域后恢复。
  // Retain the privacy pose between the password and reveal button; reset it after leaving the region.
  leavePasswordField(event: FocusEvent): void {
    const field = event.currentTarget as HTMLElement;
    if (!(event.relatedTarget instanceof Node) || !field.contains(event.relatedTarget)) {
      this.passwordFocused.set(false);
    }
  }

  // 校验表单并订阅登录请求；后端确认成功后进入对应功能页面。
  // Validate the form and subscribe to login; navigate after the backend confirms success.
  onSubmit(username: string, password: string): void {
    if (this.isSubmitting()) {
      return;
    }

    this.errorMessage.set('');
    this.credentialsRejected.set(false);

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
        page.showPassword.set(false);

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
        page.credentialsRejected.set(error.status === 401);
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
      // 仅识别后端明确的停用提示，其他 403 继续显示入口权限错误。
      // Recognize only the explicit inactive-account message; other 403 responses retain the entrance-permission error.
      const inactiveMessage = 'Your account is inactive. Please contact your administrator.';
      if (error.error?.message === inactiveMessage) return inactiveMessage;
      return 'Your account cannot use this login entrance.';
    }

    if (error.status === 409) {
      return 'Please log out before signing in again.';
    }

    return 'Login is temporarily unavailable. Please try again later.';
  }
}