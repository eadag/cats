import { IconComponent } from '../../../components/icon/icon.component';
import { Component, Input } from '@angular/core';
import { CurrencyPipe, DecimalPipe } from '@angular/common';

// 两种额度共用展示组件，金额和天数按各自单位格式化。
// Share one allowance card while formatting money and days in their respective units.
@Component({
  selector: 'app-allowance-card', standalone: true, imports: [IconComponent, CurrencyPipe, DecimalPipe],
  styleUrl: './allowance-card.component.scss',
  template: `
    <article>
      <h2><app-icon class="section-icon" [name]="money ? 'wallet' : 'calendar'" /> {{ entitlement ? (money ? 'Default Training Budget' : 'Default Training Days') : (money ? 'Remaining Budget' : 'Remaining Training Days') }}</h2>
      <div class="ring" [style.background]="ringBackground"><div class="center"><strong>{{ displayAmount == null ? '—' : money ? (displayAmount | currency: 'SGD' : 'symbol-narrow' : '1.0-2') : (displayAmount | number: '1.0-1') }}</strong><span>{{ entitlement ? (money ? 'SGD per year' : 'days per year') : (money ? 'SGD remaining' : 'days remaining') }}</span></div></div>
      @if (entitlement) {
        <p>Default annual entitlement</p>
      } @else {
      <p>{{ money ? 'Total budget:' : 'Total training days:' }} <strong>{{ total == null ? '—' : money ? (total | currency: 'SGD' : 'symbol-narrow' : '1.0-2') : (total | number: '1.0-1') + ' days' }}</strong></p>
      <div class="legend"><span><i [style.background]="color"></i>Remaining</span><span><i class="used"></i>Used / reserved @if (used !== null) { ({{ money ? (used | currency: 'SGD' : 'symbol-narrow' : '1.0-2') : (used | number: '1.0-1') }}) }</span></div>
      }
    </article>`
})
export class AllowanceCardComponent {
  @Input() money = false;
  // 个人资料显示职位默认额度；首页仍使用默认的余额模式。
  // Show designation entitlement on the profile while keeping Home in balance mode.
  @Input() entitlement = false;
  @Input() remaining: number | undefined;
  @Input() total: number | undefined;

  // 默认额度使用年度标准值，不受已使用或预占金额影响。
  // Use the annual standard for entitlement, independently of used or reserved amounts.
  get displayAmount(): number | undefined { return this.entitlement ? this.total : this.remaining; }

  // 金额与天数使用固定颜色，不根据余额高低添加健康标签。
  // Use fixed colors for money and days without health labels based on the remaining amount.
  get color(): string { return this.money ? '#2563eb' : '#047857'; }

  // 余额高于当前标准时不虚构负数用量；此时无法由差值推算已用额度。
  // Do not invent negative usage when the remaining balance exceeds the current standard entitlement.
  get used(): number | null {
    if (this.total === undefined || this.remaining === undefined || this.remaining > this.total) return null;
    return this.total - this.remaining;
  }

  // 零额度不除零；绘制范围限制在百分之零到一百，真实数值不变。
  // Avoid division by zero and clamp only the drawing percentage, never the displayed values.
  get ringBackground(): string {
    // 默认额度的实色圆环仅展示标准额度，不表达剩余比例。
    // A solid entitlement ring presents the standard, not a remaining-balance percentage.
    if (this.entitlement) return this.total == null ? '#e5eaf1' : this.color;
    const percent = this.total && this.remaining !== undefined ? Math.max(0, Math.min(100, this.remaining / this.total * 100)) : 0;
    return 'conic-gradient(' + this.color + ' ' + percent + '%, #e5eaf1 0)';
  }
}
