import { IconComponent } from '../icon/icon.component';
import { Component, EventEmitter, Input, Output } from '@angular/core';
import { ListSort, SortOption } from './list-sort';

// 卡片、附件及事件明细列表使用统一的字段与方向选择器。
// Use consistent field and direction controls for cards, attachments and event detail lists.
@Component({
  imports: [IconComponent],
  selector: 'app-sort-control', standalone: true,
  template: `<label>Sort by <select #field [value]="sorter.key()" [attr.aria-label]="label + ' sort by'" (change)="select(field.value)">
    <option value="">Default order</option>@for (option of options; track option.key) { <option [value]="option.key">{{ option.label }}</option> }
  </select></label><button type="button" [disabled]="!sorter.key()" [attr.aria-label]="label + ' sort direction: ' + sorter.direction()" (click)="reverse()"><app-icon [name]="sorter.direction() === 'ascending' ? 'chevron-up' : 'chevron-down'" /> {{ sorter.direction() === 'ascending' ? 'Ascending' : 'Descending' }}</button>`,
  styles: [`:host { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; margin: 12px 0; color: #475569; font-size: var(--text-body); }
    label { display: inline-flex; align-items: center; gap: 8px; } select, button { min-height: 32px; padding: 5px 8px; border: 1px solid #cbd5e1; border-radius: 7px; background: white; color: #334155; font: inherit; }
    select { max-width: 210px; } button { cursor: pointer; } button:disabled { opacity: .5; cursor: default; }
    select:focus-visible, button:focus-visible { outline: 2px solid #2563eb; outline-offset: 2px; }`]
})
export class SortControlComponent {
  @Input({ required: true }) sorter!: ListSort;
  @Input({ required: true }) options: SortOption[] = [];
  @Input() label = 'List';
  @Output() sortChange = new EventEmitter<void>();

  // 更换字段后通知所属列表返回第一页。
  // Reset the owning list to page one after changing the field.
  select(key: string): void { this.sorter.select(key); this.sortChange.emit(); }

  // 反转当前方向并重置所属列表页码。
  // Reverse the direction and reset the owning list's page.
  reverse(): void { this.sorter.reverse(); this.sortChange.emit(); }
}
