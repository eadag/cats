import { ChangeDetectionStrategy, Component, ElementRef, OnDestroy, input } from '@angular/core';

// 猫猫机器人只负责视觉反馈，不接收密码或决定登录权限。
// The cat robot handles visual feedback only; it never receives passwords or decides access.
@Component({
  selector: 'app-login-robot',
  standalone: true,
  templateUrl: './login-robot.component.html',
  styleUrl: './login-robot.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '[class.private]': 'protecting()',
    '[class.peeking]': 'peeking()',
    '[class.peek-left]': 'peekLeft()',
    '[class.thinking]': 'busy()',
    '[class.concerned]': 'hasError()',
    '[class.shaking]': 'shaking()',
    '[class.listening]': 'listening()'
  }
})
export class LoginRobotComponent implements OnDestroy {
  readonly protecting = input(false);
  readonly peeking = input(false);
  // 使用屏幕方向，确保机器人始终朝登录表单偷看。
  // Use screen direction so the robot always peeks toward the sign-in form.
  readonly peekLeft = input(false);
  readonly busy = input(false);
  readonly hasError = input(false);
  readonly shaking = input(false);
  readonly listening = input(false);
  private frame: number | null = null;
  private pointerX = 0;
  private pointerY = 0;

  // 取得自己的 DOM 容器，把轻量的视线动画限制在本组件内。
  // Obtain this component's DOM container and keep lightweight gaze animation local.
  constructor(private readonly element: ElementRef<HTMLElement>) {}

  // 每帧最多更新一次眼睛和头部角度；只读取光标坐标，不读取输入内容。
  // Update eyes and head at most once per frame, reading pointer coordinates only.
  followPointer(event: PointerEvent): void {
    if (event.pointerType === 'touch') return;
    this.pointerX = event.clientX;
    this.pointerY = event.clientY;
    if (this.frame !== null) return;
    const robot = this;
    this.frame = requestAnimationFrame(function () {
      robot.frame = null;
      const host = robot.element.nativeElement;
      const bounds = host.getBoundingClientRect();
      const x = Math.max(-1, Math.min(1, (robot.pointerX - bounds.left - bounds.width / 2) / 400));
      const y = Math.max(-1, Math.min(1, (robot.pointerY - bounds.top - bounds.height / 2) / 300));
      host.style.setProperty('--gaze-x', x * 9 + 'px');
      host.style.setProperty('--gaze-y', y * 6 + 'px');
      host.style.setProperty('--head-turn', x * 6 + 'deg');
    });
  }

  // 光标离开页面时恢复正视，并取消尚未执行的动画帧。
  // Restore forward gaze when the pointer leaves and cancel any queued frame.
  resetGaze(): void {
    if (this.frame !== null) cancelAnimationFrame(this.frame);
    this.frame = null;
    const host = this.element.nativeElement;
    host.style.setProperty('--gaze-x', '0px');
    host.style.setProperty('--gaze-y', '0px');
    host.style.setProperty('--head-turn', '0deg');
  }

  // 离开登录页后清理动画任务，不留下后台监听器或计时器。
  // Clean up animation work when leaving login without background listeners or timers.
  ngOnDestroy(): void { this.resetGaze(); }
}
