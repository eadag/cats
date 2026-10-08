import { Component, EventEmitter, Input, Output } from '@angular/core';
import { ListSort } from './list-sort';

// 使用真正的表头与按钮，支持键盘操作和屏幕阅读器的排序方向提示。
// Use a real table header and button with keyboard access and screen-reader sort direction.
@Component({
  selector: 'th[appSortHeader]', standalone: true,
  host: { '[attr.aria-sort]': "sorter.key() === sortKey ? sorter.direction() : 'none'", 'scope': 'col' },
  template: `<button type="button" (click)="change()" [title]="sorter.key() === sortKey && sorter.direction() === 'ascending' ? 'Sort descending' : 'Sort ascending'">
    <span><ng-content /></span><svg viewBox="0 0 10 14" aria-hidden="true" focusable="false">
      <path d="M5 1 9 5H1Z" [class.selected]="sorter.key() === sortKey && sorter.direction() === 'ascending'" />
      <path d="m5 13 4-4H1Z" [class.selected]="sorter.key() === sortKey && sorter.direction() === 'descending'" />
    </svg></button>`,
  styles: [`button { display: inline; max-width: 100%; padding: 0; border: 0; background: none; color: inherit; font: inherit; font-weight: inherit; text-align: inherit; white-space: normal; cursor: pointer; }
    span { overflow-wrap: normal; word-break: normal; } svg { display: inline-block; vertical-align: middle; margin-left: 4px; width: 9px; height: 13px; fill: #a2adbd; } path.selected { fill: #1d4ed8; }
    button:hover { color: #1d4ed8; } button:focus-visible { outline: 2px solid #2563eb; outline-offset: 3px; border-radius: 2px; }`]
})
export class SortHeaderComponent {
  @Input({ required: true }) sorter!: ListSort;
  @Input({ required: true }) sortKey!: string;
  @Output() sortChange = new EventEmitter<void>();

  // 更新排序后通知所属列表重置自己的页码，不影响其他列表。
  // Notify the owning list to reset its page after sorting without affecting other lists.
  change(): void { this.sorter.toggle(this.sortKey); this.sortChange.emit(); }
}
