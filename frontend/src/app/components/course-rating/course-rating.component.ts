import { Component, Input } from '@angular/core';
import { DecimalPipe } from '@angular/common';

// 五颗固定星星按小数填充；无评价与零分明确区分。
// Fill five fixed stars fractionally, distinguishing no reviews from a zero score.
@Component({
  selector: 'app-course-rating', standalone: true, imports: [DecimalPipe],
  template: `<span class="rating" role="img" [attr.aria-label]="label" [title]="label">
    <span class="stars" aria-hidden="true">@for (star of stars; track star) {
      <span class="star"><svg viewBox="0 0 24 24"><path [attr.d]="path" /></svg><span class="fill" [style.width.%]="fill(star)"><svg viewBox="0 0 24 24"><path [attr.d]="path" /></svg></span></span>
    }</span><span class="score">{{ average == null ? 'No ratings' : (average | number:'1.1-1') }}</span>
    </span>`,
  styles: [`.rating{display:inline-flex;align-items:center;gap:5px;white-space:nowrap}.stars{display:inline-flex;gap:1px}.star{position:relative;display:block;width:var(--rating-star-size,13px);height:var(--rating-star-size,13px)}.star svg{display:block;width:var(--rating-star-size,13px);height:var(--rating-star-size,13px);fill:#dce2eb}.fill{position:absolute;inset:0 auto 0 0;overflow:hidden}.fill svg{fill:#e8a015}.score{font-size:max(var(--text-body), var(--rating-score-size,14px));font-weight:600;color:#65738a;letter-spacing:0}`]
})
export class CourseRatingComponent {
  @Input() average: number | null | undefined;
  @Input() count = 0;
  readonly stars = [0, 1, 2, 3, 4];
  readonly path = 'M12 1.8 15.15 8.2 22.2 9.22 17.1 14.2 18.3 21.2 12 17.9 5.7 21.2 6.9 14.2 1.8 9.22 8.85 8.2Z';
  // 一星对应一分，例如 4.3 的第五颗星填充 30%。
  // Each star represents one point: the fifth star at 4.3 is filled 30 percent.
  fill(star: number): number { return Math.round(Math.max(0, Math.min(1, (this.average ?? 0) - star)) * 100); }
  // 辅助阅读同时说明评价数，不公开个人资料。
  // Describe the average and review count accessibly without personal information.
  get label(): string { return this.average == null ? 'No ratings yet' : this.average.toFixed(1) + ' out of 5' + (this.count > 0 ? ' · ' + this.count + (this.count === 1 ? ' review' : ' reviews') : ''); }
}
