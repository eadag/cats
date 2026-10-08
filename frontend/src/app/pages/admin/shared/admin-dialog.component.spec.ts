import { TestBed } from '@angular/core/testing';
import { AdminDialogComponent } from './admin-dialog.component';

// 测试环境不实现原生 dialog；仅模拟打开状态，真实焦点隔离另外在浏览器验证。
// The test DOM lacks native dialog methods; simulate open state and verify real focus isolation in the browser.
beforeAll(function () {
  HTMLDialogElement.prototype.showModal = function () { this.setAttribute('open', ''); };
  HTMLDialogElement.prototype.close = function () { this.removeAttribute('open'); };
});

describe('Admin dialog', function () {
  it('prevents Escape during a save and emits dismissal when idle', function () {
    const fixture = TestBed.createComponent(AdminDialogComponent);
    fixture.componentRef.setInput('title', 'Edit Employee');
    fixture.detectChanges();
    const page = fixture.componentInstance;
    const listener = vi.fn(); page.dismiss.subscribe(listener);
    const dialog: HTMLDialogElement = fixture.nativeElement.querySelector('dialog');
    expect(dialog.getAttribute('aria-label')).toBe('Edit Employee');
    fixture.componentRef.setInput('busy', true); fixture.detectChanges();
    const savingCancel = new Event('cancel', { cancelable: true }); dialog.dispatchEvent(savingCancel);
    expect(savingCancel.defaultPrevented).toBe(true); expect(listener).not.toHaveBeenCalled();
    expect(fixture.nativeElement.querySelector('button').disabled).toBe(true);
    fixture.componentRef.setInput('busy', false); fixture.detectChanges();
    dialog.dispatchEvent(new Event('cancel', { cancelable: true }));
    expect(listener).toHaveBeenCalledOnce();
  });
});
