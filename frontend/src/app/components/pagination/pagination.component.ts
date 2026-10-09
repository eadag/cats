import { IconComponent } from '../icon/icon.component';
import { LIST_PAGE_SIZE } from './pagination.config';
import { Component, EventEmitter, Input, Output } from '@angular/core';

// 所有列表共用编号分页，不使用无限滚动或列表内部滚动条。
// Share numbered pagination across lists without infinite scrolling or internal list scrollbars.
@Component({
  imports: [IconComponent],
  selector: 'app-pagination', standalone: true, styleUrl: './pagination.component.scss',
  template: `
    <nav [attr.aria-label]="label + ' pagination'">
      <span class="range" aria-live="polite">{{ first }}–{{ last }} of {{ totalItems }}</span>
      <div class="pages">
        <button type="button" [disabled]="current <= 1 || disabled" (click)="select(current - 1)" aria-label="Previous page"><app-icon name="chevron-left" /></button>
        @for (number of numbers; track $index) {
          @if (number === 0) { <span aria-hidden="true">…</span> }
          @else { <button type="button" [class.active]="number === current" [attr.aria-current]="number === current ? 'page' : null" [attr.aria-label]="'Page ' + number" [disabled]="disabled || totalItems === 0" (click)="select(number)">{{ number }}</button> }
        }
        <button type="button" [disabled]="current >= totalPages || disabled || totalItems === 0" (click)="select(current + 1)" aria-label="Next page"><app-icon name="chevron-right" /></button>
      </div>
    </nav>`
})
export class PaginationComponent {
  @Input() totalItems = 0;
  @Input() pageSize = LIST_PAGE_SIZE;
  @Input() page = 1;
  @Input() label = 'Records';
  @Input() disabled = false;
  @Output() pageChange = new EventEmitter<number>();

  // 空列表仍保留第一页位置，但不能向前或向后翻页。
  // Keep the first-page position for empty lists while disabling navigation.
  get totalPages(): number { return Math.max(1, Math.ceil(this.totalItems / Math.max(1, this.pageSize))); }

  // 列表变短时限制当前页，避免显示不存在的页码。
  // Clamp the current page when the list shrinks to avoid nonexistent page numbers.
  get current(): number { return Math.max(1, Math.min(this.page, this.totalPages)); }

  // 以一为起点显示当前页范围，空列表显示零。
  // Display a one-based range and zero for an empty list.
  get first(): number { return this.totalItems === 0 ? 0 : (this.current - 1) * this.pageSize + 1; }

  // 最后一页不能超出实际记录总数。
  // Keep the last displayed index within the actual record count.
  get last(): number { return Math.min(this.current * this.pageSize, this.totalItems); }

  // 总页数较大时保留首尾及当前相邻页，避免分页按钮挤出屏幕。
  // Keep first, last and neighboring pages when there are many pages so controls fit the screen.
  get numbers(): number[] {
    const result: number[] = [];
    for (let n = 1; n <= this.totalPages; n++) {
      if (this.totalPages <= 7 || n === 1 || n === this.totalPages || Math.abs(n - this.current) <= 1) {
        if (result.length && n - result[result.length - 1] > 1) result.push(0);
        result.push(n);
      }
    }
    return result;
  }

  // 仅通知合法页码，不执行数据库查询或页面滚动。
  // Emit valid page changes without database access or page scrolling.
  select(page: number): void {
    if (!this.disabled && page >= 1 && page <= this.totalPages && this.totalItems > 0) this.pageChange.emit(page);
  }
}
