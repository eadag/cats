import { IconComponent } from '../icon/icon.component';
import { Component, ElementRef, HostListener, Input, OnChanges, forwardRef } from '@angular/core';
import {
  ControlValueAccessor,
  NG_VALUE_ACCESSOR,
  NG_VALIDATORS,
  ValidationErrors,
  Validator,
} from '@angular/forms';

@Component({
  imports: [IconComponent],
  selector: 'app-english-date-input',
  standalone: true,
  templateUrl: './english-date-input.component.html',
  styleUrl: './english-date-input.component.scss',
  providers: [
    {
      provide: NG_VALUE_ACCESSOR,
      useExisting: forwardRef(function () {
        return EnglishDateInputComponent;
      }),
      multi: true,
    },
    {
      provide: NG_VALIDATORS,
      useExisting: forwardRef(function () {
        return EnglishDateInputComponent;
      }),
      multi: true,
    },
  ],
})
export class EnglishDateInputComponent implements ControlValueAccessor, Validator, OnChanges {
  @Input() mode: 'date' | 'month' | 'datetime-local' = 'date';
  @Input() label = 'Date';
  @Input() disabled = false;
  @Input() min = '';
  @Input() max = '';
  readonly months = [
    'January',
    'February',
    'March',
    'April',
    'May',
    'June',
    'July',
    'August',
    'September',
    'October',
    'November',
    'December',
  ];
  readonly weekdays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  value = '';
  opened = false;
  viewYear = 1;
  viewMonth = 0;
  left = 0;
  top = 0;
  private change: (value: string) => void = function () {};
  private revalidate: () => void = function () {};
  private touched: () => void = function () {};
  // 输入和弹出的日历均由页面显示英文，不使用操作系统语言的日期控件。
  // Render the input and calendar in English without operating-system date controls.
  constructor(private readonly element: ElementRef<HTMLElement>) {}
  // 保留服务器使用的 ISO 日期格式，不改变 API 的数据格式。
  // Keep the server's ISO date format without changing the API contract.
  writeValue(value: unknown): void {
    this.value = typeof value === 'string' ? value : '';
  }
  // 连接 Angular 表单的值变化回调。
  // Connect the Angular form's value-change callback.
  registerOnChange(fn: (value: string) => void): void {
    this.change = fn;
  }
  // 连接 Angular 表单的已触碰状态回调。
  // Connect the Angular form's touched-state callback.
  registerOnTouched(fn: () => void): void {
    this.touched = fn;
  }
  // 保存期间禁用输入并关闭选择器。
  // Disable input and close the picker while saving.
  setDisabledState(disabled: boolean): void {
    this.disabled = disabled;
    if (disabled) this.opened = false;
  }
  // 日期限制改变后重新验证；禁用时关闭日历。
  // Revalidate when date limits change and close the picker when disabled.
  ngOnChanges(): void {
    if (this.disabled) this.opened = false;
    this.revalidate();
  }
  // 通知 Angular 外部限制已改变。
  // Notify Angular when external validation constraints change.
  registerOnValidatorChange(fn: () => void): void {
    this.revalidate = fn;
  }
  // 所有输入提示使用英文或 ISO 格式。
  // Use English or ISO format for every input hint.
  get placeholder(): string {
    return this.mode === 'month'
      ? 'YYYY-MM'
      : this.mode === 'datetime-local'
        ? 'YYYY-MM-DD HH:mm'
        : 'YYYY-MM-DD';
  }
  // 将 API 的时间分隔符显示为空格，方便阅读。
  // Display the API time separator as a space for readability.
  get display(): string {
    return this.value.replace('T', ' ');
  }
  // 根据日期和时间精度验证真实公历日期，并保留最小和最大值限制。
  // Validate real Gregorian dates and time precision while preserving minimum and maximum limits.
  validate(): ValidationErrors | null {
    if (!this.value) return null;
    const pattern =
      this.mode === 'month'
        ? /^\d{4}-\d{2}$/
        : this.mode === 'datetime-local'
          ? /^\d{4}-\d{2}-\d{2}T([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/
          : /^\d{4}-\d{2}-\d{2}$/;
    const day = this.mode === 'month' ? this.value + '-01' : this.value.slice(0, 10);
    const parsed = new Date(day + 'T00:00:00Z');
    if (
      !pattern.test(this.value) ||
      !Number.isFinite(parsed.getTime()) ||
      parsed.toISOString().slice(0, 10) !== day ||
      Number(day.slice(0, 4)) < 1
    )
      return { englishDate: true };
    if ((this.min && this.value < this.min) || (this.max && this.value > this.max))
      return { dateRange: true };
    return null;
  }
  // 手动输入也会触发表单验证，避免非法日期进入提交请求。
  // Validate manual entry as well so invalid dates cannot be submitted.
  input(event: Event): void {
    this.commit((event.target as HTMLInputElement).value.trim().replace(' ', 'T'));
  }
  // 写回表单时统一通知 Angular。
  // Notify Angular whenever a value is committed.
  commit(value: string): void {
    if (this.disabled) return;
    this.value = value;
    this.change(value);
    this.touched();
  }
  // 离开输入框后标记已访问。
  // Mark the control as touched after leaving the input.
  blur(): void {
    this.touched();
  }
  // 以当前值或新加坡今日打开日历，并保持弹层在窗口内部。
  // Open at the current value or Singapore's current date and keep the panel inside the viewport.
  toggle(): void {
    if (this.disabled) return;
    if (this.opened) {
      this.close();
      return;
    }
    const fallback = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Singapore',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date());
    const current = this.value && !this.validate() ? this.value : fallback;
    this.viewYear = Number(current.slice(0, 4));
    this.viewMonth = Number(current.slice(5, 7)) - 1;
    const rect = this.element.nativeElement.getBoundingClientRect();
    this.left = Math.max(8, Math.min(rect.left, window.innerWidth - 308));
    this.top = Math.max(8, Math.min(rect.bottom + 6, window.innerHeight - 350));
    this.opened = true;
  }
  // 关闭后将键盘焦点返回文本输入框。
  // Return keyboard focus to the text input after closing.
  close(): void {
    this.opened = false;
    this.element.nativeElement.querySelector('input')?.focus();
  }
  // 月份切换不改变已保存的字段值。
  // Browsing months does not change the saved field value.
  move(offset: number): void {
    const month = this.viewMonth + offset;
    if (month < 0 && this.viewYear > 1) {
      this.viewYear--;
      this.viewMonth = 11;
    } else if (month > 11 && this.viewYear < 9999) {
      this.viewYear++;
      this.viewMonth = 0;
    } else if (month >= 0 && month <= 11) this.viewMonth = month;
  }
  // 年份输入只允许公历可用范围。
  // Restrict year navigation to the supported Gregorian range.
  yearChanged(event: Event): void {
    const year = Number((event.target as HTMLInputElement).value);
    if (Number.isInteger(year) && year >= 1 && year <= 9999) this.viewYear = year;
  }
  // 月份名称始终为英文。
  // Keep month names in English.
  monthChanged(event: Event): void {
    this.viewMonth = Number((event.target as HTMLSelectElement).value);
  }
  // 构建不受时区影响的 ISO 月份。
  // Build an ISO month independently of time zones.
  get monthValue(): string {
    return (
      String(this.viewYear).padStart(4, '0') + '-' + String(this.viewMonth + 1).padStart(2, '0')
    );
  }
  // 日历从星期一开始，用空格补齐月初。
  // Start the calendar on Monday and pad the beginning of the month.
  get days(): number[] {
    const first = new Date(this.monthValue + '-01T00:00:00Z');
    const end = new Date(first);
    end.setUTCMonth(end.getUTCMonth() + 1);
    end.setUTCDate(0);
    return [
      ...Array((first.getUTCDay() + 6) % 7).fill(0),
      ...Array.from({ length: end.getUTCDate() }, function (_, index) {
        return index + 1;
      }),
    ];
  }
  // 输出选择日期的标准表示。
  // Return a selected day's canonical date string.
  date(day: number): string {
    return this.monthValue + '-' + String(day).padStart(2, '0');
  }
  // 禁用超出允许范围的日期；时间精度仍由表单校验。
  // Disable out-of-range days; the form also validates time precision.
  unavailable(day: number): boolean {
    const date = this.date(day);
    return (
      (!!this.min && date < this.min.slice(0, 10)) || (!!this.max && date > this.max.slice(0, 10))
    );
  }
  // 选择日期时保留已有时间，新时间默认零点并可在文本框中编辑。
  // Preserve an existing time when choosing a date; a new time defaults to midnight and remains editable.
  choose(day: number): void {
    if (this.unavailable(day)) return;
    const time = this.value.match(/T([0-2]\d:[0-5]\d)/)?.[1] ?? '00:00';
    this.commit(this.date(day) + (this.mode === 'datetime-local' ? 'T' + time : ''));
    this.close();
  }
  // 月份字段只提交年月。
  // Submit only the year and month for month controls.
  chooseMonth(): void {
    this.commit(this.monthValue);
    this.close();
  }
  // 清空可选筛选项；必填规则仍由外层表单决定。
  // Clear optional filters while leaving required validation to the parent form.
  clear(): void {
    this.commit('');
    this.close();
  }
  // 点击控件外部关闭日历，不修改字段。
  // Close on outside clicks without modifying the field.
  @HostListener('document:click', ['$event']) outside(event: MouseEvent): void {
    if (this.opened && !this.element.nativeElement.contains(event.target as Node))
      this.opened = false;
  }
  // Escape 可关闭键盘打开的选择器。
  // Escape closes the picker for keyboard users.
  @HostListener('keydown.escape', ['$event']) escape(event: Event): void {
    if (this.opened) {
      event.stopPropagation();
      this.close();
    }
  }
  // 滚动或缩放时关闭浮层，防止浮层脱离输入框。
  // Close on scroll or resize so the panel does not detach from its input.
  @HostListener('window:scroll') @HostListener('window:resize') reposition(): void {
    this.opened = false;
  }
}
