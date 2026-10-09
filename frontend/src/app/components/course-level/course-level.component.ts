import { Component, input } from '@angular/core';

// 闪电只表示课程难度与时长等级，与满意度星级分开。
// Lightning represents difficulty and duration, separately from satisfaction stars.
@Component({
  selector: 'app-course-level', standalone: true,
  template: `@if(count(); as count) { <span class="level" role="img" [attr.aria-label]="'Course level ' + count + ' out of 5'" [attr.title]="decorative() ? null : 'Course level ' + count + ' out of 5'">@for (bolt of bolts; track bolt) {<svg viewBox="0 0 24 24" aria-hidden="true">
      <defs><linearGradient [attr.id]="gradientId + '-' + bolt" x1="0" y1="0" x2="0.8" y2="1">
        <stop offset="0%" stop-color="#ff8069" /><stop offset="45%" stop-color="#f52f43" /><stop offset="100%" stop-color="#bd1235" />
      </linearGradient></defs>
      <path class="bolt" [attr.fill]="'url(#' + gradientId + '-' + bolt + ')'" d="M13.4 1.8 4.2 13h6.4l-.5 9.2L20 10.1h-7Z" />
      <path class="highlight" d="m12.6 4.8-5.3 6.5h4.9" />
    </svg>}</span> } @else { <span class="unrated">Level not set</span> }`,
  styles: [`.level{display:inline-flex;gap:2px;align-items:center;vertical-align:middle}.level svg{width:var(--lightning-size,19px);height:var(--lightning-size,19px);overflow:visible;filter:drop-shadow(0 0 1px #ff354d99) drop-shadow(0 0 3px #f43f5e66)}.bolt{stroke:#ff9b91;stroke-width:.7;stroke-linejoin:round}.highlight{fill:none;stroke:#ffd4c7;stroke-width:.7;stroke-linecap:round;stroke-linejoin:round;opacity:.85}.unrated{font-size:var(--text-body);color:#64748b}`]
})
export class CourseLevelComponent {
  // 每个组件使用独立渐变 ID，避免同页多个课程图标互相引用。
  // Give each component its own gradient ID so course icons never reference another instance.
  private static nextId = 0;
  readonly gradientId = 'course-lightning-' + CourseLevelComponent.nextId++;
  readonly decorative = input(false);
  readonly count = input<number | null | undefined>(null);
  // 等级范围保持 1–5；只更换图标，不改变等级公式。
  // Keep levels within 1–5; changing icons does not change the level formula.
  get bolts(): number[] { return Array.from({length: Math.max(0, Math.min(5, this.count() ?? 0))}, function (_, i) { return i; }); }
}
