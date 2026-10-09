import { ValidateFormDirective, ValidationFieldDirective } from '../../../directives/validate-form.directive';
import { IconComponent } from '../../../components/icon/icon.component';
import { ListSort, SortValue, valueAt } from '../../../components/sorting/list-sort';
import { SortHeaderComponent } from '../../../components/sorting/sort-header.component';
import { AdminDialogComponent } from '../shared/admin-dialog.component';
import { ADMIN_LIST_PAGE_SIZE } from '../../../components/pagination/pagination.config';
import { Component, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { Observable, firstValueFrom } from 'rxjs';
import { PaginationComponent } from '../../../components/pagination/pagination.component';
import { AdminEmployeeService } from '../../../services/admin-employee.service';
import type { AdminEmployee, CreateEmployeeInput, EmployeeDesignation, EmployeeDirectory, EmployeeRole, EmployeeRow } from '../../../models/admin-employee.model';

@Component({ selector: 'app-admin-employees', standalone: true,
  imports: [ValidateFormDirective, ValidationFieldDirective, IconComponent, SortHeaderComponent, AdminDialogComponent, CommonModule, FormsModule, PaginationComponent], templateUrl: './employees.component.html', styleUrl: './employees.component.scss' })
export class EmployeesComponent implements OnInit {
  readonly listSort = new ListSort('employee.employeeId');

  data = signal<EmployeeDirectory | null>(null);
  loading = signal(false); busy = signal(false); error = signal(''); notice = signal('');
  selected = signal<EmployeeRow | null>(null); mode = signal<'list' | 'view' | 'edit' | 'create'>('list');
  confirmation = signal<'bulk' | 'deactivate' | null>(null);
  search = ''; roleFilter = ''; designationFilter = ''; statusFilter = ''; page = 1; readonly pageSize = ADMIN_LIST_PAGE_SIZE;
  form: CreateEmployeeInput = this.emptyForm();
  managerId: number | null = null; balanceAmount: number | null = null; balanceDays: number | null = null;
  readonly year = new Date().getFullYear();
  // 注入员工管理接口，不在页面直接访问数据库。
  // Inject the administration API without accessing the database from the page.
  constructor(private readonly service: AdminEmployeeService) {}
  // 打开页面时读取真实记录。
  // Load real records when the page opens.
  ngOnInit(): void { void this.load(); }
  // 新增表单独立初始化，避免残留上一位员工的密码或角色。
  // Initialize a fresh form without retaining another employee's password or roles.
  emptyForm(): CreateEmployeeInput {
    return { username: '', password: '', fullName: '', email: '', jobTitle: '', designationId: null, reportingManagerId: null, roleIds: [] };
  }
  // 刷新后重新取得选中员工，避免继续展示修改前的状态。
  // Refresh the selected employee after loading to avoid showing stale state.
  async load(): Promise<void> {
    this.loading.set(true); this.error.set('');
    try {
      const data = await firstValueFrom(this.service.load()); this.data.set(data);
      const id = this.selected()?.employee.employeeId;
      if (id != null) {
        for (const row of data.rows) if (row.employee.employeeId === id) { this.selected.set(row); this.fillForm(row); }
      }
      this.page = Math.max(1, Math.min(this.page, Math.ceil(this.filtered.length / this.pageSize)));
    } catch (error) { this.error.set(this.message(error)); }
    finally { this.loading.set(false); }
  }
  // 搜索和三个筛选条件组合使用；不包含 Allowance 筛选。
  // Combine search and three filters; there is no Allowance filter.
  get filtered(): EmployeeRow[] {
    const result: EmployeeRow[] = []; const text = this.search.trim().toLowerCase();
    for (const row of this.data()?.rows ?? []) {
      const item = row.employee;
      if (text && !(item.employeeNumber + ' ' + item.fullName + ' ' + item.username + ' ' + item.email).toLowerCase().includes(text)) continue;
      if (this.roleFilter && !this.hasRole(item, this.roleFilter)) continue;
      if (this.designationFilter && String(item.designationId) !== this.designationFilter) continue;
      if (this.statusFilter && item.isActive !== (this.statusFilter === 'active')) continue;
      result.push(row);
    }
    return result;
  }
  // 仅渲染当前页，不使用无限滚动。
  // Render only the current numbered page without infinite scrolling.
  get visibleRows(): EmployeeRow[] { return this.listSort.apply(this.filtered, this.sortValue.bind(this)).slice((this.page - 1) * this.pageSize, this.page * this.pageSize); }
  // 修改筛选后返回第一页。
  // Return to page one when filters change.
  filterChanged(): void { this.page = 1; }
  // 匹配后台角色名称，不依赖角色 ID 的具体格式。
  // Match backend role names without depending on the format of role IDs.
  hasRole(employee: AdminEmployee, name: string): boolean {
    for (const role of employee.roles) if (role.roleName.trim().toUpperCase() === name.trim().toUpperCase()) return true;
    return false;
  }
  // 只为在职且可参加培训的员工补建余额。
  // Initialize balances only for active employees with personal training access.
  eligible(row: EmployeeRow): boolean { return row.employee.isActive && (this.hasRole(row.employee, 'STAFF') || this.hasRole(row.employee, 'MANAGER')); }
  // 余额读取失败不计入未初始化人数。
  // Do not count failed balance reads as missing allocations.
  get missing(): EmployeeRow[] {
    const rows: EmployeeRow[] = [];
    for (const row of this.data()?.rows ?? []) if (this.eligible(row) && !row.balance && !row.balanceFailed) rows.push(row);
    return rows;
  }
  // 提示在职员工的直属经理缺失情况，不强制给顶层经理分配经理。
  // Report missing managers among active employees without forcing a manager for the top level.
  get missingManagers(): number {
    let count = 0;
    for (const row of this.data()?.rows ?? []) if (this.eligible(row) && row.employee.reportingManagerId == null) count++;
    return count;
  }
  // 显示职位名称，未找到时明确显示不可用。
  // Show the designation name or an explicit unavailable value.
  designation(id: number): EmployeeDesignation | undefined {
    for (const item of this.data()?.designations ?? []) if (item.designationId === id) return item;
    return undefined;
  }
  // 根据关联 ID 显示经理姓名，包括历史停用经理。
  // Resolve the manager name by ID, including historical inactive managers.
  managerName(id: number | null): string {
    if (id == null) return 'No manager';
    for (const row of this.data()?.rows ?? []) if (row.employee.employeeId === id) return row.employee.fullName;
    return 'Unavailable';
  }
  // 经理选项仅包含其他在职经理；循环关系仍由后端验证。
  // Offer other active managers; the backend still validates reporting cycles.
  get managers(): AdminEmployee[] {
    const result: AdminEmployee[] = [];
    for (const row of this.data()?.rows ?? []) if (row.employee.isActive && this.hasRole(row.employee, 'MANAGER') && row.employee.employeeId !== this.selected()?.employee.employeeId) result.push(row.employee);
    return result;
  }
  // 图条按余额分配时的职位标准计算，夹紧视觉长度但不修改金额。
  // Base bars on the allocation designation; clamp only visual lengths, not amounts.
  percent(row: EmployeeRow, days: boolean): number {
    if (!row.balance) return 0;
    const ref = this.designation(row.balance.budgetDesignationId);
    const total = days ? ref?.annualEntitledDays : ref?.annualEntitledBudget;
    if (!total) return 0;
    return Math.min(100, Math.max(0, (days ? row.balance.remainingDays : row.balance.remainingBalance) / total * 100));
  }
  // 打开详情并分开维护资料、经理、角色和余额。
  // Open details with separate profile, manager, role and balance controls.
  open(row: EmployeeRow, edit: boolean): void {
    this.selected.set(row); this.fillForm(row); this.mode.set(edit ? 'edit' : 'view'); this.error.set(''); this.notice.set('');
  }
  // 用当前记录填充表单；密码始终保持空白。
  // Populate current values while always leaving the password blank.
  fillForm(row: EmployeeRow): void {
    const e = row.employee;
    this.form = { ...this.emptyForm(), fullName: e.fullName, email: e.email, jobTitle: e.jobTitle, designationId: e.designationId, username: e.username };
    this.managerId = e.reportingManagerId; this.balanceAmount = row.balance?.remainingBalance ?? null; this.balanceDays = row.balance?.remainingDays ?? null;
  }
  // 打开新增员工表单，不自动分配管理员权限。
  // Open a new employee form without automatically granting Admin access.
  add(): void { this.selected.set(null); this.form = this.emptyForm(); this.mode.set('create'); this.error.set(''); this.notice.set(''); }
  // 返回列表并清除敏感输入。
  // Return to the list and clear sensitive inputs.
  back(): void { if (this.busy()) return; this.form.password = ''; this.mode.set('list'); this.selected.set(null); this.confirmation.set(null); this.error.set(''); }
  // 新增表单保存所选角色 ID。
  // Track selected role IDs in the creation form.
  toggleNewRole(role: EmployeeRole, checked: boolean): void {
    const index = this.form.roleIds.indexOf(role.roleId);
    if (checked && index < 0) this.form.roleIds.push(role.roleId);
    if (!checked && index >= 0) this.form.roleIds.splice(index, 1);
  }
  // 显示后端校验错误；网络和会话错误使用可理解的提示。
  // Show server validation errors with readable network and session messages.
  message(error: unknown): string {
    if (error instanceof HttpErrorResponse) {
      if (error.status === 401) return 'Your session has expired. Please sign in again.';
      if (error.status === 0) return 'Cannot connect to the server. Please try again.';
      if (typeof error.error?.message === 'string') return error.error.message;
    }
    return 'The request could not be completed. Please try again.';
  }
  // 每个保存动作只调用一个写入接口，避免多接口部分成功却提示整体已保存。
  // Each save calls one write endpoint to avoid presenting partial multi-request updates as a complete save.
  // 成功后关闭弹窗并刷新列表；失败则保留表单与错误。
  // Close and refresh after success; preserve the form and error on failure.
  async save(request: Observable<unknown>, success: string): Promise<void> {
    if (this.busy()) return;
    this.busy.set(true); this.error.set(''); this.notice.set('');
    try {
      await firstValueFrom(request);
      this.form.password = ''; this.mode.set('list'); this.selected.set(null); this.confirmation.set(null);
      this.notice.set(success); await this.load();
    }
    catch (error) { this.error.set(this.message(error)); }
    finally { this.busy.set(false); }
  }
  // 新建时检查角色与 BCrypt 字节上限，成功后清空密码。
  // Check roles and the BCrypt byte limit on creation, then clear the password on success.
  async create(): Promise<void> {
    if (this.busy()) return;
    if (!this.form.roleIds.length) { this.error.set('Select at least one role.'); return; }
    if (new TextEncoder().encode(this.form.password).length > 72) { this.error.set('Password must not exceed 72 UTF-8 bytes.'); return; }
    this.busy.set(true); this.error.set(''); this.notice.set('');
    try {
      await firstValueFrom(this.service.create({ ...this.form, roleIds: [...this.form.roleIds] }));
      this.form = this.emptyForm(); this.mode.set('list'); this.notice.set('Employee created. Initialise their balance when ready.'); await this.load();
    } catch (error) { this.error.set(this.message(error)); }
    finally { this.busy.set(false); }
  }
  // 保存资料，不修改登录名、经理或余额。
  // Save profile details without changing the username, manager or balance.
  saveProfile(): void {
    const row = this.selected(); if (!row) return;
    const { fullName, email, jobTitle, designationId } = this.form;
    void this.save(this.service.update(row.employee.employeeId, { fullName, email, jobTitle, designationId }), 'Profile saved. Existing training balances are unchanged.');
  }
  // 单独保存汇报关系。
  // Save the reporting relationship separately.
  saveManager(): void { const row = this.selected(); if (row) void this.save(this.service.manager(row.employee.employeeId, this.managerId), 'Reporting manager saved.'); }
  // 单独更改角色，后端保护最后一个角色及当前管理员权限。
  // Change one role; the backend protects the last role and the current Admin's access.
  changeRole(role: EmployeeRole): void {
    const row = this.selected(); if (row) void this.save(this.service.role(row.employee.employeeId, role.roleId, !this.hasRole(row.employee, role.roleName)), 'Role assignment saved.');
  }
  // 初始化单个缺失余额，保留所有已有记录。
  // Initialize one missing balance while retaining existing records.
  initialize(row: EmployeeRow): void { if (this.eligible(row) && !row.balance && !row.balanceFailed) void this.save(this.service.initialize(row.employee.employeeId), 'Training balance initialised.'); }
  // 保存当前余额；这里的值是替换值，不是增加值。
  // Save current remaining amounts as replacement values, not increments.
  saveBalance(): void {
    const row = this.selected(); if (!row || this.balanceAmount == null || this.balanceDays == null) return;
    void this.save(this.service.adjust(row.employee.employeeId, this.balanceAmount, this.balanceDays), 'Remaining training balance saved.');
  }
  // 仅编辑模式确认后允许停用；查看详情不会触发停用，历史记录继续保留。
  // Allow deactivation only after confirmation in Edit mode; viewing details never deactivates an account or removes history.
  deactivate(): void {
    const row = this.selected();
    if (this.mode() !== 'edit' || this.confirmation() !== 'deactivate' || this.busy() || this.loading()
        || !row?.employee.isActive || row.employee.employeeId === this.data()?.currentId) return;
    this.confirmation.set(null);
    void this.save(this.service.deactivate(row.employee.employeeId), 'Employee deactivated. Historical records have been retained.');
  }
  // 批量补建逐个执行；如有失败明确报告成功数和失败人员，不重试已有余额。
  // Initialize missing balances sequentially; report successes and failures without resetting existing balances.
  async initializeMissing(): Promise<void> {
    if (this.busy()) return;
    const targets = [...this.missing]; this.confirmation.set(null); this.busy.set(true); this.error.set('');
    let count = 0; const failures: string[] = [];
    for (const row of targets) {
      try { await firstValueFrom(this.service.initialize(row.employee.employeeId)); count++; }
      catch (error) {
        failures.push(row.employee.fullName + ': ' + this.message(error));
        if (error instanceof HttpErrorResponse && (error.status === 401 || error.status === 403 || error.status === 0)) break;
      }
    }
    this.notice.set(count + ' of ' + targets.length + ' missing balances initialised. Existing balances were not reset.');
    await this.load(); if (failures.length) this.error.set(failures.join(' ')); this.busy.set(false);
  }

  // 按显示名称或真实数值排序，不按关联 ID 或格式化货币文本排序。
  // Sort displayed names or numeric values, not foreign IDs or formatted currency text.
  sortValue(row: EmployeeRow, key: string): SortValue {
    if (key === 'designation') return this.designation(row.employee.designationId)?.designationName;
    if (key === 'manager') return this.managerName(row.employee.reportingManagerId);
    if (key === 'roles') return row.employee.roles.map(function (role) { return role.roleName; }).sort().join(', ');
    if (key === 'status') return row.employee.isActive ? 'Active' : 'Inactive';
    return valueAt(row, key);
  }
}
