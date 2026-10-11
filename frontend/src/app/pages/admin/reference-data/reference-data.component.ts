import { ValidateFormDirective, ValidationFieldDirective } from '../../../directives/validate-form.directive';
import { IconComponent } from '../../../components/icon/icon.component';
import { ListSort, SortValue, valueAt } from '../../../components/sorting/list-sort';
import { SortHeaderComponent } from '../../../components/sorting/sort-header.component';
import { AdminDialogComponent } from '../shared/admin-dialog.component';
import { ADMIN_LIST_PAGE_SIZE } from '../../../components/pagination/pagination.config';
import { EnglishDateInputComponent } from '../../../components/date-input/english-date-input.component';
import { Component, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { firstValueFrom, forkJoin, of } from 'rxjs';
import { PaginationComponent } from '../../../components/pagination/pagination.component';
import { AdminManagementService } from '../../../services/admin-management.service';
import type {
  ReferenceKind,
  ReferenceRecord,
  AdminCalendarEvent,
} from '../../../models/admin-management.model';
import { REFERENCE_CONFIG } from './reference-config';
import { adminError, displayName, endDate } from '../shared/admin-format';
import { AdminMonthComponent } from '../shared/admin-month.component';

@Component({
  selector: 'app-reference-data',
  standalone: true,
  imports: [ValidateFormDirective, ValidationFieldDirective, IconComponent, SortHeaderComponent, AdminDialogComponent,
    EnglishDateInputComponent,
    CommonModule,
    FormsModule,
    PaginationComponent,
    AdminMonthComponent,
  ],
  templateUrl: './reference-data.component.html',
  styleUrl: '../shared/admin-page.scss',
})
export class ReferenceDataComponent implements OnInit {
  readonly listSort = new ListSort();

  readonly pageSize = ADMIN_LIST_PAGE_SIZE;
  readonly kind: ReferenceKind;
  readonly config;
  readonly display = displayName;
  readonly year = new Date().getFullYear();
  rows = signal<ReferenceRecord[]>([]);
  related = signal<ReferenceRecord[]>([]);
  loading = signal(false);
  busy = signal(false);
  loaded = signal(false);
  error = signal('');
  notice = signal('');
  editing = signal(false);
  editId: number | null = null;
  form: ReferenceRecord = {};
  page = 1;
  search = '';
  status = '';
  yearFilter = '';
  calendar = false;
  pending = signal<{ item: ReferenceRecord; action: 'activate' | 'deactivate' | 'delete' } | null>(null);
  // 路由决定本页维护哪类资料，共享表单保持操作一致。
  // The route selects the reference type while shared forms keep interactions consistent.
  constructor(
    private readonly api: AdminManagementService,
    route: ActivatedRoute,
  ) {
    this.kind = route.snapshot.data['referenceKind'];
    this.config = REFERENCE_CONFIG[this.kind];
    this.listSort.setDefault(this.kind === 'holidays' ? 'holidayStartDate' : this.config.fields[0].key);
  }
  // 进入页面读取真实资料。
  // Load actual reference records on entry.
  ngOnInit(): void {
    void this.load();
  }
  // 计数使用实际员工或课程关联，失败不会替换为虚构的零值。
  // Derive counts from actual employees or courses; failed reads never become invented zeroes.
  async load(): Promise<void> {
    this.loading.set(true);
    this.error.set('');
    try {
      const data = await firstValueFrom(
        forkJoin({
          rows: this.api.records(
            this.config.path + (this.config.status ? '?includeInactive=true' : ''),
          ),
          related:
            this.kind === 'holidays'
              ? of([] as ReferenceRecord[])
              : this.api.records(
                  this.kind === 'designations' ? '/employees' : '/courses?includeInactive=true',
                ),
        }),
      );
      if (this.kind === 'holidays')
        data.rows.sort(function (a, b) {
          return String(a['holidayStartDate']).localeCompare(String(b['holidayStartDate']));
        });
      this.rows.set(data.rows);
      this.related.set(data.related);
      this.loaded.set(true);
      this.page = Math.max(1, Math.min(this.page, Math.ceil(this.filtered.length / this.pageSize)));
    } catch (error) {
      this.error.set(adminError(error));
    } finally {
      this.loading.set(false);
    }
  }
  // 搜索与状态、年份组合筛选。
  // Combine search with status and year filters.
  get filtered(): ReferenceRecord[] {
    const result: ReferenceRecord[] = [];
    const query = this.search.trim().toLowerCase();
    for (const row of this.rows()) {
      if (query && !Object.values(row).join(' ').toLowerCase().includes(query)) continue;
      if (this.status && row['active'] !== (this.status === 'active')) continue;
      if (this.yearFilter && !String(row['holidayStartDate']).startsWith(this.yearFilter)) continue;
      result.push(row);
    }
    return result;
  }
  // 表格每页五条，不使用内部滚动。
  // Render five table rows per numbered page without internal scrolling.
  get visible(): ReferenceRecord[] {
    return this.listSort.apply(this.filtered, this.sortValue.bind(this)).slice((this.page - 1) * this.pageSize, this.page * this.pageSize);
  }
  // 可选年份来自已保存假期，同时保留今年和明年。
  // Build year options from saved holidays plus the current and following years.
  get years(): number[] {
    const years = new Set([this.year, this.year + 1]);
    for (const row of this.rows()) years.add(Number(String(row['holidayStartDate']).slice(0, 4)));
    return [...years].sort();
  }
  // 重置筛选页码。
  // Reset pagination after filter changes.
  filterChanged(): void {
    this.page = 1;
  }
  // 统计关联资料，不按名称猜测关系。
  // Count related records by IDs rather than guessing relationships from names.
  count(row: ReferenceRecord): number {
    let count = 0;
    for (const item of this.related()) if (item[this.config.id] === row[this.config.id]) count++;
    return count;
  }
  // 金额保留新币单位，枚举使用英文可读名称。
  // Format money in SGD and use readable English enum names.
  value(row: ReferenceRecord, key: string): string {
    // 领域编号保留原始大小写，不使用名称的首字母大写格式。
    // Preserve domain code casing instead of applying display-name title casing.
    if (key === 'domainCode') return String(row[key] ?? '—');
    if (key === 'annualEntitledBudget')
      return new Intl.NumberFormat('en-SG', { style: 'currency', currency: 'SGD' }).format(
        Number(row[key]),
      );
    return displayName(row[key]);
  }
  // 打开新增或编辑，表单只复制可编辑属性。
  // Open creation or editing with only editable properties copied to the form.
  edit(row: ReferenceRecord | null = null): void {
    this.editId = row ? Number(row[this.config.id]) : null;
    this.form = {};
    for (const field of this.config.fields)
      this.form[field.key] = row?.[field.key] ?? (field.type === 'number' ? (field.min ?? 0) : '');
    this.editing.set(true);
    this.error.set('');
    this.notice.set('');
  }
  // 校验小数位和整数天数，保存后更新列表。
  // Validate decimal precision and whole holiday days, then refresh after saving.
  async save(): Promise<void> {
    if (this.busy()) return;
    for (const field of this.config.fields)
      if (field.type === 'number') {
        const value = Number(this.form[field.key]);
        if (
          !Number.isFinite(value) ||
          (field.step === '1'
            ? !Number.isInteger(value)
            : Math.abs(value * 100 - Math.round(value * 100)) > 0.000001)
        ) {
          this.error.set(
            'Check the number format: money and days allow at most two decimals; holiday duration must be a whole number.',
          );
          return;
        }
      }
    this.busy.set(true);
    this.error.set('');
    try {
      await firstValueFrom(this.api.save(this.config.path, this.editId, this.form));
      this.editing.set(false);
      this.notice.set(this.config.singular + ' saved.');
      await this.load();
    } catch (error) {
      this.error.set(adminError(error));
    } finally {
      this.busy.set(false);
    }
  }
  // 启停和删除前要求确认，保留其他共享参考资料的处理规则。
  // Confirm status changes and deletion while preserving rules for the other shared reference types.
  async confirm(): Promise<void> {
    const pending = this.pending();
    if (!pending || this.busy()) return;
    this.busy.set(true);
    this.error.set('');
    try {
      const id = Number(pending.item[this.config.id]);
      if (pending.action === 'delete') await firstValueFrom(this.api.deleteHoliday(id));
      else
        await firstValueFrom(this.api.action(this.config.path + '/' + id + '/' + pending.action));
      this.pending.set(null);
      this.notice.set('Changes saved.');
      await this.load();
    } catch (error) {
      this.error.set(adminError(error));
    } finally {
      this.busy.set(false);
    }
  }
  // 公共假期日历使用全部假期，按真实日期跨度显示，不受隐藏的表格筛选影响。
  // Use all holidays across their actual date spans, unaffected by hidden table filters.
  get holidayEvents(): AdminCalendarEvent[] {
    const events: AdminCalendarEvent[] = [];
    for (const item of this.rows())
      events.push({
        key: 'holiday-' + item['holidayId'],
        title: String(item['holidayName']),
        start: String(item['holidayStartDate']),
        end: endDate(String(item['holidayStartDate']), Number(item['holidayDuration'])),
        kind: 'HOLIDAY',
        detail: Number(item['holidayDuration']) + ' calendar days',
      });
    return events;
  }

  // 按显示名称或真实数值排序，不按关联 ID 或格式化货币文本排序。
  // Sort displayed names or numeric values, not foreign IDs or formatted currency text.
  sortValue(row: ReferenceRecord, key: string): SortValue {
    if (key === 'count') return this.count(row);
    if (key === 'status') return row['active'] ? 'Active' : 'Inactive';
    return valueAt(row, key);
  }

}
