import { ChangeDetectionStrategy, Component } from '@angular/core';
import { IconComponent } from '../icon/icon.component';

// 所有入口共用学士帽品牌标志和系统全称，颜色由所在页头决定。
// Share the graduation-cap identity and system name, inheriting colors from the header.
@Component({
  selector: 'app-brand', standalone: true, imports: [IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<app-icon name="graduation" /><span class="wordmark">CATS</span><span class="divider"></span><span class="full-name">Course Application Tracking System</span>`,
  styles: `:host { display: inline-flex; align-items: center; gap: 10px; color: inherit; white-space: nowrap; } app-icon { --icon-size: 35px; color: #e2efff; } .wordmark { font-size: 25px; font-weight: 800; letter-spacing: 1px; } .divider { width: 1px; height: 23px; margin: 0 4px; background: #c6d9f54d; } .full-name { color: #d7e4f7; font-size:var(--text-body); font-weight: 400; letter-spacing: .15px; } @media(max-width:1000px) { .full-name { max-width: 225px; white-space: normal; line-height: 1.5; } } @media(max-width:760px) { .divider,.full-name { display: none; } .wordmark { font-size: 21px; } app-icon { --icon-size: 29px; } }`
})
export class BrandComponent {}
