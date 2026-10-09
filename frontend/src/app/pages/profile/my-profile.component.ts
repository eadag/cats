import { ValidateFormDirective, ValidationFieldDirective } from '../../directives/validate-form.directive';
import { IconComponent } from '../../components/icon/icon.component';
import { AllowanceCardComponent } from '../staff/home/allowance-card.component';
import type { MyProfile } from '../../models/profile.model';
import { RetryButtonComponent } from '../../components/retry-button/retry-button.component';
import { Component, DestroyRef, ElementRef, ViewChild, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ProfileService } from '../../services/profile.service';

@Component({
  selector: 'app-my-profile', standalone: true, imports: [ValidateFormDirective, ValidationFieldDirective, IconComponent, AllowanceCardComponent, RetryButtonComponent, FormsModule, RouterLink],
  templateUrl: './my-profile.component.html', styleUrl: './my-profile.component.scss'
})
export class MyProfileComponent {
  private readonly service = inject(ProfileService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly router = inject(Router);
  readonly username = signal('');
  readonly profile = signal<MyProfile | null>(null);
  readonly loading = signal(false);
  readonly loadError = signal('');
  readonly editing = signal(false);
  readonly busy = signal(false);
  readonly changed = signal(false);
  readonly uncertain = signal(false);
  readonly message = signal('');
  currentPassword = '';
  newPassword = '';
  confirmPassword = '';
  private dialog?: HTMLDialogElement;

  // 表单渲染后打开原生模态框，隔离背景并将焦点放在当前密码输入框。
  // Open the native modal after rendering, isolating the background and focusing the current password.
  @ViewChild('passwordDialog')
  set passwordDialog(element: ElementRef<HTMLDialogElement> | undefined) {
    this.dialog = element?.nativeElement;
    this.dialog?.showModal();
  }

  // Escape 与取消按钮走相同流程；保存期间禁止关闭弹窗。
  // Handle Escape like Cancel and prevent dismissal while a save is in progress.
  dismissDialog(event: Event): void {
    event.preventDefault();
    this.cancel();
  }


  // 进入页面读取个人资料，不自动打开修改密码表单。
  // Read personal details on entry without automatically opening the password form.
  constructor() { this.load(); }

  // 保持 Staff、Manager 或 Admin 原有的登录入口。
  // Retain the current Staff, Manager or Admin login entrance.
  get loginPath(): string { return this.router.url.startsWith('/admin') ? '/admin/login' : '/staff/login'; }

  // 读取失败时明确显示重试提示，不使用示例用户名。
  // Show a retry message on load failure without substituting a sample username.
  load(): void {
    if (this.loading() || this.busy()) return;
    this.loading.set(true); this.loadError.set(''); this.profile.set(null); const page = this;
    this.service.getMyProfile().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: function (profile) { page.username.set(profile.username); page.profile.set(profile); page.loading.set(false); },
      error: function () { page.loading.set(false); page.loadError.set('Unable to load your profile. Please try again.'); }
    });
  }

  // 用户点击后才打开修改密码弹窗。
  // Open the password dialog only when the user chooses to change the password.
  startEditing(): void {
    if (this.loading() || this.loadError() || this.busy() || this.changed()) return;
    this.clearPasswords(); this.message.set(''); this.editing.set(true);
  }

  // 取消编辑时清空内存中的密码，不提交任何请求。
  // Clear passwords from memory when cancelling without sending a request.
  cancel(): void {
    if (this.busy()) return;
    this.dialog?.close(); this.clearPasswords(); this.message.set(''); this.editing.set(false);
  }

  // 表单只检查输入格式；当前密码是否正确必须由服务器判断，不裁剪密码。
  // Check input format only; the server must verify the current password, without trimming passwords.
  save(): void {
    if (!this.editing() || this.busy() || this.changed() || this.uncertain()) return;
    this.message.set('');
    if (!this.currentPassword.trim() || !this.newPassword.trim() || !this.confirmPassword.trim()) { this.message.set('Complete all three password fields.'); return; }
    const encoder = new TextEncoder();
    if (encoder.encode(this.currentPassword).length > 72 || encoder.encode(this.newPassword).length > 72) { this.message.set('Passwords must not exceed 72 UTF-8 bytes.'); return; }
    if (this.newPassword !== this.confirmPassword) { this.message.set('The new passwords do not match.'); return; }
    if (this.newPassword === this.currentPassword) { this.message.set('Choose a new password different from your current password.'); return; }
    this.busy.set(true); const page = this;
    this.service.changePassword({ currentPassword: this.currentPassword, newPassword: this.newPassword, confirmPassword: this.confirmPassword })
      .pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: function () { page.busy.set(false); page.changed.set(true); page.dialog?.close(); page.editing.set(false); page.clearPasswords(); },
        error: function (error: HttpErrorResponse) {
          page.busy.set(false);
          if (error.status === 0 || error.status >= 500) {
            page.uncertain.set(true); page.clearPasswords();
            page.message.set('The result could not be confirmed. Sign out and sign in again to check your password before retrying.');
          } else if (error.status === 401) {
            page.clearPasswords(); page.message.set('Your session has expired. Please sign in again.');
          } else page.message.set(typeof error.error?.message === 'string' ? error.error.message : 'Unable to change your password. Please try again.');
        }
      });
  }

  // 密码字段只保留在当前表单，成功或取消后全部清空。
  // Keep passwords only in the current form and clear them after success or cancellation.
  private clearPasswords(): void { this.currentPassword = ''; this.newPassword = ''; this.confirmPassword = ''; }
}
