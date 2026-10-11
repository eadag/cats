import { Directive, ElementRef, OnDestroy, OnInit, inject } from '@angular/core';
import { FormGroupDirective, NgForm, NgControl } from '@angular/forms';

type Field = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;

// 在页面边界统一校验并定位字段，不执行业务写入或替代后端校验。
// Validate and locate fields at the UI boundary without performing writes or replacing server validation.
@Directive({ selector: '[appValidateForm]', standalone: true })
export class ValidateFormDirective implements OnInit, OnDestroy {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly templateForm = inject(NgForm, { self: true, optional: true });
  private readonly reactiveForm = inject(FormGroupDirective, { self: true, optional: true });
  private readonly messages = new Map<HTMLElement, { node: HTMLElement; target: HTMLElement; previousInvalid: string | null }>();
  private readonly controls = new Map<HTMLElement, NgControl>();
  private attempted = false;
  private timer?: ReturnType<typeof setTimeout>;
  private static sequence = 0;
  private readonly onSubmit = this.submit.bind(this);
  private readonly onClick = this.click.bind(this);
  private readonly onChange = this.refresh.bind(this);
  private readonly onReset = this.reset.bind(this);

  // 注册实际 Angular 控件，动态 name 属性和自定义日期组件也能读取模型校验结果。
  // Register actual Angular controls so dynamic names and custom dates expose their validation state.
  register(field: HTMLElement, control: NgControl): void { this.controls.set(field, control); }

  // 动态字段移除时同步注销，避免保留已关闭表单的引用。
  // Unregister dynamic fields when they leave the view.
  unregister(field: HTMLElement): void { this.controls.delete(field); }

  // 捕获提交先于 Angular 的提交处理；保留原生按钮、Enter 和外部 form 按钮的行为。
  // Capture submission before Angular handlers, including Enter and external form-associated buttons.
  ngOnInit(): void {
    if (this.host instanceof HTMLFormElement) this.host.noValidate = true;
    this.host.addEventListener('submit', this.onSubmit, true);
    this.host.addEventListener('click', this.onClick, true);
    this.host.addEventListener('input', this.onChange);
    this.host.addEventListener('change', this.onChange);
    this.host.addEventListener('reset', this.onReset);
  }

  // 销毁时移除监听和动态提示，避免页面切换后留下计时器。
  // Remove listeners, generated messages and scheduled work when the view is destroyed.
  ngOnDestroy(): void {
    this.host.removeEventListener('submit', this.onSubmit, true);
    this.host.removeEventListener('click', this.onClick, true);
    this.host.removeEventListener('input', this.onChange);
    this.host.removeEventListener('change', this.onChange);
    this.host.removeEventListener('reset', this.onReset);
    this.reset();
  }

  // 无效输入阻止提交，避免尚未填完就调用现有保存方法。
  // Stop incomplete submissions before invoking the existing save handler.
  private submit(event: Event): void {
    this.attempted = true;
    if (!this.validate(true)) { event.preventDefault(); event.stopImmediatePropagation(); }
  }

  // 非表单审批按钮显式触发同一校验；普通按钮仅刷新已显示的提示。
  // Explicit review actions use the same validation; other clicks only refresh existing feedback.
  private click(event: Event): void {
    const target = event.target as HTMLElement;
    if (target.closest('[data-validation-reset]')) { this.reset(); return; }
    const button = target.closest('[data-validate-action]');
    if (button && this.host.contains(button) && !button.matches(':disabled')) this.submit(event);
    else this.refresh();
  }

  // 等本轮 Angular 模型更新后重新校验，修正字段不会反复抢走焦点。
  // Revalidate after Angular updates its model without stealing focus while the user corrects input.
  private refresh(): void {
    if (!this.attempted) return;
    clearTimeout(this.timer);
    const self = this;
    this.timer = setTimeout(function () { self.validate(false); }, 0);
  }

  // 重置表单时移除所有本指令添加的错误状态。
  // Clear this directive's error state when the form is reset.
  private reset(): void { clearTimeout(this.timer); this.attempted = false; this.clear(); }

  // 按文档顺序检查控件，单选组只显示一条错误，自定义日期与附件也参与定位。
  // Check fields in document order, with one message per radio group and support for dates and attachments.
  private validate(focus: boolean): boolean {
    this.clear();
    let first: HTMLElement | null = null;
    const radios = new Set<string>();
    const fields = this.host.querySelectorAll<HTMLElement>('input, select, textarea, app-english-date-input, [data-required-missing], [data-required-group]');
    for (const field of fields) {
      if (field.closest('app-english-date-input') && field.tagName !== 'APP-ENGLISH-DATE-INPUT') continue;
      if (field.matches(':disabled, [hidden], [type="hidden"]') || field.closest('[hidden]')) continue;
      if (field instanceof HTMLInputElement && field.type === 'radio') {
        if (radios.has(field.name)) continue;
        radios.add(field.name);
      }
      const message = this.errorFor(field);
      if (!message) continue;
      const target = field.tagName === 'APP-ENGLISH-DATE-INPUT' || field.hasAttribute('data-required-group')
        ? field.querySelector<HTMLElement>('input:not(:disabled), select:not(:disabled), button:not(:disabled)') : field;
      if (!target || target.matches(':disabled')) continue;
      this.show(field, target, message);
      if (!first) first = target;
    }
    if (first && focus) {
      first.scrollIntoView?.({ block: 'center', behavior: 'auto' });
      first.focus({ preventScroll: true });
    }
    return first === null;
  }

  // 合并 Angular 与浏览器的字段规则；必填文本不接受纯空格，禁用字段不参与。
  // Combine Angular and native field constraints; reject whitespace-only required text and skip disabled fields.
  private errorFor(field: HTMLElement): string {
    const name = field.getAttribute('name') ?? field.getAttribute('formControlName');
    const control = this.controls.get(field)?.control ?? (name ? (this.templateForm?.form ?? this.reactiveForm?.form)?.get(name) : null);
    if (control?.disabled) return '';
    const label = this.label(field);
    if (field.hasAttribute('data-required-group')) return field.querySelector('input:checked') ? '' : 'Select at least one ' + label.toLowerCase() + '.';
    if (field.hasAttribute('data-required-missing')) return field.getAttribute('data-required-missing') === 'true' ? label + ' is required.' : '';
    const input = field.tagName === 'APP-ENGLISH-DATE-INPUT' ? field.querySelector<HTMLInputElement>('input') : field as Field;
    if (!input || input.matches(':disabled')) return '';
    // 自动填充可能只更新 DOM；在校验登录字段前同步其可见值，密码保持原样。
    // Autofill may update only the DOM; sync visible reactive text values without trimming passwords.
    if (this.reactiveForm && control && input instanceof HTMLInputElement && ['text', 'password', 'email'].includes(input.type) && control.value !== input.value) {
      control.setValue(input.value, { emitEvent: false });
    }
    const checkable = input instanceof HTMLInputElement && ['checkbox', 'radio'].includes(input.type);
    const required = field.hasAttribute('required') || !!control?.hasError('required');
    if (required && (control?.hasError('required') || (!checkable && !String(input.value ?? '').trim()) ||
      (input instanceof HTMLInputElement && input.type === 'checkbox' && !input.checked) ||
      (input instanceof HTMLInputElement && input.type === 'radio' && !Array.from(this.host.querySelectorAll<HTMLInputElement>('input[type="radio"]')).some(function (radio) { return radio.name === input.name && radio.checked; })))) {
      // 确认类字段可提供明确的操作提示，避免把整句勾选说明拼接成必填错误。
      // Confirmation fields may supply an actionable message instead of appending a required suffix to the full label.
      return field.dataset['requiredMessage'] || label + ' is required.';
    }
    if (control?.hasError('email') || input.validity?.typeMismatch) return 'Enter a valid ' + label.toLowerCase() + '.';
    if (control?.invalid || (input.validity && !input.validity.valid)) return 'Check ' + label.toLowerCase() + ' and enter a valid value.';
    return '';
  }

  // 从可见标签获取英文名称，不把下拉选项、星号或已有报错拼进提示。
  // Read visible labels without including select options, required stars or existing error messages.
  private label(field: HTMLElement): string {
    if (field.dataset['validationLabel']) return field.dataset['validationLabel'];
    const radio = field instanceof HTMLInputElement && field.type === 'radio';
    const source = radio ? field.closest('fieldset')?.querySelector('legend') :
      (field as Field).labels?.[0] ?? field.closest('label');
    if (source) {
      const copy = source.cloneNode(true) as HTMLElement;
      for (const child of copy.querySelectorAll('input, select, textarea, app-english-date-input, .required-marker, .validation-message')) child.remove();
      const text = copy.textContent?.trim();
      if (text) return text;
    }
    return field.getAttribute('label') ?? field.getAttribute('aria-label') ?? 'This field';
  }

  // 用文本节点显示错误并关联读屏提示，保留字段原有帮助文字。
  // Render text-only feedback and associate it accessibly while preserving existing help text.
  private show(field: HTMLElement, target: HTMLElement, text: string): void {
    const node = this.host.ownerDocument.createElement('span');
    node.id = 'validation-error-' + ++ValidateFormDirective.sequence;
    node.className = 'field-error validation-message'; node.textContent = text; node.setAttribute('role', 'alert');
    // 勾选项的错误放在整个标签之后，保留勾选框与说明的同行布局。
    // Place checkbox feedback after the complete label to preserve the checkbox-and-text row.
    const anchor = field instanceof HTMLInputElement && field.type === 'radio' ? field.closest('fieldset')! :
      field instanceof HTMLInputElement && field.type === 'checkbox' ? field.closest('label') ?? field :
      field.closest('.input-shell, .input-wrap, .file-picker') ?? field;
    anchor.insertAdjacentElement('afterend', node);
    const previousInvalid = target.getAttribute('aria-invalid');
    target.setAttribute('aria-invalid', 'true'); target.classList.add('validation-invalid');
    target.setAttribute('aria-describedby', [target.getAttribute('aria-describedby'), node.id].filter(Boolean).join(' '));
    this.messages.set(field, { node, target, previousInvalid });
  }

  // 只清除本指令创建的标记，不移除页面原来的帮助文字或服务端报错。
  // Remove only generated markers, retaining page-owned help text and server errors.
  private clear(): void {
    for (const entry of this.messages.values()) {
      const ids = (entry.target.getAttribute('aria-describedby') ?? '').split(' ').filter(function (id) { return id && id !== entry.node.id; });
      if (ids.length) entry.target.setAttribute('aria-describedby', ids.join(' ')); else entry.target.removeAttribute('aria-describedby');
      if (entry.previousInvalid === null) entry.target.removeAttribute('aria-invalid'); else entry.target.setAttribute('aria-invalid', entry.previousInvalid);
      entry.target.classList.remove('validation-invalid'); entry.node.remove();
    }
    this.messages.clear();
  }
}

// 将字段连接到最近的校验容器；普通搜索和筛选控件没有容器时不受影响。
// Connect fields to the nearest validation container without affecting ordinary search and filters.
@Directive({ selector: '[ngModel], [formControlName]', standalone: true })
export class ValidationFieldDirective implements OnInit, OnDestroy {
  private readonly field = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly control = inject(NgControl, { self: true, optional: true });
  private readonly form = inject(ValidateFormDirective, { skipSelf: true, optional: true });

  // 提供实际控件引用，不依赖 DOM 是否保留 name 属性。
  // Provide the actual control reference rather than relying on a reflected name attribute.
  ngOnInit(): void { if (this.control) this.form?.register(this.field, this.control); }

  // 字段销毁后释放校验关联。
  // Release the validation association when the field is destroyed.
  ngOnDestroy(): void { this.form?.unregister(this.field); }
}
