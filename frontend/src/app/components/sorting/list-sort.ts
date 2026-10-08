import { signal } from '@angular/core';

export type SortAtom = string | number | boolean | null | undefined;
export type SortValue = SortAtom | readonly SortAtom[];
export interface SortOption { key: string; label: string; }
const collator = new Intl.Collator('en', { numeric: true, sensitivity: 'base' });

// 读取普通字段或关联字段路径；缺失值保持为空，不转换成零。
// Read plain or nested fields while retaining missing values rather than turning them into zero.
export function valueAt(row: unknown, path: string): SortValue {
  let value: unknown = row;
  for (const part of path.split('.')) {
    if (value == null || typeof value !== 'object') return null;
    value = (value as Record<string, unknown>)[part];
  }
  return typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean' ? value : null;
}

// 每个列表独立保存默认与当前排序；先对完整结果排序再分页。
// Keep default and selected ordering per list, sorting the full result before pagination.
export class ListSort {
  readonly key = signal('');
  readonly direction = signal<'ascending' | 'descending'>('ascending');

  // 初始化真实默认排序，让箭头与首次显示的数据顺序一致。
  // Initialise the actual default order so the indicator matches the first rendered rows.
  constructor(private defaultKey = '', private defaultDirection: 'ascending' | 'descending' = 'ascending') {
    this.select('');
  }

  // 切换列表类型时更新默认规则，并清除上一类列表的排序。
  // Reset the default rule when changing list types, discarding the previous list's selection.
  setDefault(key: string, direction: 'ascending' | 'descending' = 'ascending'): void {
    this.defaultKey = key; this.defaultDirection = direction; this.select('');
  }

  // 同一列再次点击反转顺序，新列从升序开始。
  // Reverse the same column on another click and begin a new column in ascending order.
  toggle(key: string): void {
    this.direction.set(this.key() === key && this.direction() === 'ascending' ? 'descending' : 'ascending');
    this.key.set(key);
  }

  // 下拉选择新字段时恢复升序，空字段恢复页面原有默认顺序。
  // Start ascending for a selected field; an empty field restores the page's original order.
  select(key: string): void { this.key.set(key || this.defaultKey); this.direction.set(key ? 'ascending' : this.defaultDirection); }

  // 为无表头的列表反转当前排序方向。
  // Reverse the selected sort direction for lists without table headers.
  reverse(): void { this.direction.set(this.direction() === 'ascending' ? 'descending' : 'ascending'); }

  // 只排序副本，每条记录的显示值只取一次；相同值保持原相对顺序。
  // Sort a copy and resolve each value once, retaining the original relative order for equal values.
  apply<T>(rows: readonly T[], resolve: (row: T, key: string) => SortValue = valueAt): T[] {
    const key = this.key();
    if (!key) return [...rows];
    const direction = this.direction() === 'ascending' ? 1 : -1;
    const values = rows.map(function (row, index) { return { row, index, value: resolve(row, key) }; });
    const sort = this;
    values.sort(function (a, b) { return sort.compare(a.value, b.value, direction) || a.index - b.index; });
    return values.map(function (item) { return item.row; });
  }

  // 金额和人数按数值、ISO 日期按时间顺序比较；空值始终排最后。
  // Compare amounts and counts numerically and ISO dates chronologically; always keep missing values last.
  private compare(left: SortValue, right: SortValue, direction: number): number {
    const a = Array.isArray(left) ? left : [left];
    const b = Array.isArray(right) ? right : [right];
    for (let i = 0; i < Math.max(a.length, b.length); i++) {
      const x = a[i]; const y = b[i];
      const missingX = x == null || x === '' || (typeof x === 'number' && !Number.isFinite(x));
      const missingY = y == null || y === '' || (typeof y === 'number' && !Number.isFinite(y));
      if (missingX || missingY) {
        if (missingX !== missingY) return missingX ? 1 : -1;
        continue;
      }
      const result = typeof x === 'number' && typeof y === 'number' ? x - y : collator.compare(String(x), String(y));
      if (result) return result * direction;
    }
    return 0;
  }
}
