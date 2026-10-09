import { ChangeDetectionStrategy, Component } from '@angular/core';
import { IconComponent } from '../icon/icon.component';

// 所有入口共用学士帽品牌标志和系统全称，颜色由所在页头决定。
// Share the graduation-cap identity and system name, inheriting colors from the header.
@Component({
  selector: 'app-brand', standalone: true, imports: [IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<app-icon name="graduation" /><span class="wordmark">CATS</span><span class="divider"></span><span class="full-name">Course Application Tracking System</span>`,
  styles: `
    :host { display: inline-flex; max-width: 100%; min-width: 0; vertical-align: middle; flex-wrap: nowrap; align-items: center; gap: 10px; color: inherit; white-space: nowrap; }
    app-icon { --icon-size: 35px; color: #e2efff; flex-shrink: 0; }
    .wordmark { font-size: 25px; font-weight: 800; letter-spacing: 1px; flex-shrink: 0; }
    .divider { width: 1px; height: 23px; margin: 0 4px; background: #c6d9f54d; flex-shrink: 0; }
    .full-name { color: #d7e4f7; font-size: var(--text-body); font-weight: 400; letter-spacing: .15px; white-space: nowrap; min-width: 0; overflow: hidden; text-overflow: ellipsis; }
    @media(max-width:1000px) { .full-name { font-size: 13px; } }
    @media(max-width:760px) {
      :host { gap: 5px; }
      .wordmark { font-size: 20px; }
      app-icon { --icon-size: 24px; }
      .divider { height: 20px; margin: 0 2px; }
      .full-name { font-size: clamp(9px, 2.65vw, 12px); letter-spacing: 0; }
    }
  `
})
export class BrandComponent {}
