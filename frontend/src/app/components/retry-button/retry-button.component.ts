import { IconComponent } from '../icon/icon.component';
import { Component, EventEmitter, Input, Output } from '@angular/core';

// 所有读取失败入口共用按钮文字、外观和禁用状态。
// Share button text, appearance and disabled state across failed-read recovery actions.
@Component({
  imports: [IconComponent],
  selector: 'app-retry-button',
  standalone: true,
  template: `<button type="button" [disabled]="disabled" (click)="retry.emit()"><app-icon name="refresh" /> Try Again</button>`,
  styles: `
    :host { display: inline-block; vertical-align: middle; }
    button { display: inline-flex; align-items: center; justify-content: center; min-height: 36px; padding: 8px 14px; border: 1px solid #cbd5e1; border-radius: 8px; background: #fff; color: #1d4ed8; font-family: Arial, sans-serif; font-size: var(--text-body); font-weight: 600; line-height: 18px; white-space: nowrap; cursor: pointer; }
    button:hover:not(:disabled) { background: #eff6ff; border-color: #93b4e8; }
    button:focus-visible { outline: 2px solid #2563eb; outline-offset: 2px; }
    button:disabled { opacity: .55; cursor: not-allowed; }
  `
})
export class RetryButtonComponent {
  @Input() disabled = false;
  @Output() retry = new EventEmitter<void>();
}
