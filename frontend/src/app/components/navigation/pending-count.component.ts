import { Component, Input } from '@angular/core';

// 所有导航共用红色圆角数字角标，零与未知数量不显示。
// Share a red rounded count badge across navigation; hide zero and unknown counts.
@Component({
  selector: 'app-pending-count',
  standalone: true,
  template: `@if (count != null && count > 0) {
    <span class="pending-count" role="img" [attr.aria-label]="count + ' pending tasks'" [title]="count + ' pending tasks'">{{ count }}</span>
  }`,
  styles: [`:host { display: inline-flex; align-items: center; }
    .pending-count { display: inline-flex; align-items: center; justify-content: center; box-sizing: border-box;
      min-width: 21px; height: 21px; margin-left: 7px; padding: 0 5px; border: 1px solid #dc2626;
      border-radius: 999px; background: #dc2626; color: #fff; font-size:var(--text-body); font-weight: 700;
      line-height: 1; font-variant-numeric: tabular-nums; white-space: nowrap; }`]
})
export class PendingCountComponent {
  @Input() count: number | null | undefined = null;
}
