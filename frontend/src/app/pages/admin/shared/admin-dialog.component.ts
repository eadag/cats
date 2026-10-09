import { IconComponent } from '../../../components/icon/icon.component';
import { AfterViewInit, Component, ElementRef, EventEmitter, Input, OnDestroy, Output, ViewChild } from '@angular/core';

// 原生模态弹窗隔离背景操作，并由浏览器管理键盘焦点。
// Native modal dialogs isolate background interaction and let the browser manage keyboard focus.
@Component({
  imports: [IconComponent],
  selector: 'app-admin-dialog', standalone: true,
  template: `<dialog #dialog [attr.aria-label]="title" (cancel)="cancel($event)">
    <header><h2>{{ title }}</h2><button type="button" aria-label="Close dialog" [disabled]="busy" (click)="dismiss.emit()"><app-icon name="close" /></button></header>
    <div class="content"><ng-content /></div>
  </dialog>`,
  styles: [`
    dialog { box-sizing: border-box; width: min(1080px, calc(100vw - 40px)); max-height: calc(100dvh - 40px); margin: auto; padding: 0; border: 1px solid #dce5ef; border-radius: 16px; background: #f8fafc; color: #19314c; box-shadow: 0 24px 80px #14263f40; }
    :host(.compact) dialog { width: min(520px, calc(100vw - 40px)); }
    dialog::backdrop { background: #10223d80; }
    header { position: sticky; top: 0; z-index: 2; display: flex; align-items: center; justify-content: space-between; gap: 16px; padding: 20px 24px; border-bottom: 1px solid #e1e7ef; background: white; }
    h2 { font: 600 20px/1.4 system-ui; margin: 0; }
    button { border: 1px solid #dce5ef; background: white; color: #34536f; border-radius: 8px; font-size: 24px; width: 36px; height: 36px; cursor: pointer; }
    button:disabled { opacity: .45; cursor: not-allowed; }
    button:focus-visible { outline: 3px solid #83ace0; outline-offset: 2px; }
    .content { padding: 24px; }
    @media(max-width:650px) { dialog { width: calc(100vw - 20px); max-height: calc(100dvh - 20px); } header, .content { padding: 16px; } }
  `]
})
export class AdminDialogComponent implements AfterViewInit, OnDestroy {
  @Input() title = '';
  @Input() busy = false;
  @Output() dismiss = new EventEmitter<void>();
  @ViewChild('dialog', { static: true }) dialog!: ElementRef<HTMLDialogElement>;
  private opener: HTMLElement | null = null;

  // 显示顶层弹窗，让 Tab 留在弹窗内；记录触发按钮便于关闭后返回。
  // Open in the top layer, contain Tab focus and remember the trigger for focus restoration.
  ngAfterViewInit(): void {
    this.opener = this.dialog.nativeElement.ownerDocument.activeElement as HTMLElement | null;
    this.dialog.nativeElement.showModal();
  }
  // 保存期间不允许 Escape 丢弃表单；其他时候使用与取消按钮相同的关闭流程。
  // Block Escape while saving; otherwise follow the same dismissal flow as Cancel.
  cancel(event: Event): void {
    event.preventDefault();
    if (!this.busy) this.dismiss.emit();
  }
  // 销毁时关闭原生弹窗，并在触发按钮仍存在时恢复焦点。
  // Close on teardown and restore focus when the original trigger still exists.
  ngOnDestroy(): void {
    this.dialog.nativeElement.close();
    if (this.opener?.isConnected) this.opener.focus();
  }
}
