import { ValidateFormDirective, ValidationFieldDirective } from '../../../directives/validate-form.directive';
import { IconComponent } from '../../../components/icon/icon.component';
import { ListSort } from '../../../components/sorting/list-sort';
import { SortControlComponent } from '../../../components/sorting/sort-control.component';
import { AdminDialogComponent } from '../shared/admin-dialog.component';
import { ADMIN_LIST_PAGE_SIZE } from '../../../components/pagination/pagination.config';
import { RetryButtonComponent } from '../../../components/retry-button/retry-button.component';
import { Component, OnInit, computed, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { PaginationComponent } from '../../../components/pagination/pagination.component';
import { AdminEmployeeService } from '../../../services/admin-employee.service';
import type { AdminEmployee } from '../../../models/admin-employee.model';

interface OrganisationNode {
  employee: AdminEmployee;
  children: OrganisationNode[];
}

@Component({ selector: 'app-approval-hierarchy', standalone: true,
  imports: [ValidateFormDirective, ValidationFieldDirective, IconComponent, SortControlComponent, AdminDialogComponent, RetryButtonComponent, CommonModule, FormsModule, PaginationComponent], templateUrl: './approval-hierarchy.component.html', styleUrl: './approval-hierarchy.component.scss' })
export class ApprovalHierarchyComponent implements OnInit {
  readonly reviewSort = new ListSort('fullName');

  readonly pageSize = ADMIN_LIST_PAGE_SIZE;
  employees = signal<AdminEmployee[]>([]); loading = signal(false); busy = signal(false);
  loaded = signal(false); error = signal(''); notice = signal('');
  selectedId = signal<number | null>(null); focusId = signal<number | null>(null);
  managerEditor = signal(false);
  managerId: number | null = null;
  // 全公司视图按实际汇报关系构建，所有层级一次展开且每位员工只显示一次。
  // Build the complete reporting forest, expanding every level and showing each employee once.
  readonly companyTree = computed(function (this: ApprovalHierarchyComponent): OrganisationNode[] {
    const items = this.employees();
    const byId = new Map<number, AdminEmployee>();
    const reports = new Map<number, AdminEmployee[]>();
    for (const item of items) {
      byId.set(item.employeeId, item);
      if (item.reportingManagerId != null) {
        const group = reports.get(item.reportingManagerId) ?? [];
        group.push(item); reports.set(item.reportingManagerId, group);
      }
    }
    const visited = new Set<number>();
    function build(item: AdminEmployee): OrganisationNode {
      visited.add(item.employeeId);
      const node: OrganisationNode = { employee: item, children: [] };
      for (const child of reports.get(item.employeeId) ?? []) {
        if (!visited.has(child.employeeId)) node.children.push(build(child));
      }
      return node;
    }
    const roots: OrganisationNode[] = [];
    for (const item of items) {
      if ((item.reportingManagerId == null || !byId.has(item.reportingManagerId)) && !visited.has(item.employeeId)) roots.push(build(item));
    }
    // 异常循环组件仍显示一次；截断重复连线以避免无限递归，原始数据不改变。
    // Show cyclic components once and stop repeated edges without changing stored relationships.
    for (const item of items) if (!visited.has(item.employeeId)) roots.push(build(item));
    return roots;
  }.bind(this));
  // 顶层经理与团队保留在主图，既无经理也无下属的员工集中放在底部。
  // Keep top-level managers and teams in the main chart; group isolated employees at the bottom.
  get teamRoots(): OrganisationNode[] {
    return this.companyTree().filter(function (node) {
      return node.employee.reportingManagerId != null || node.children.length > 0;
    });
  }

  // 只移动真实的独立员工，不把缺失经理关联或循环关系误标成无直属经理。
  // Move only truly independent employees, not broken manager references or circular relationships.
  get independentRoots(): OrganisationNode[] {
    return this.companyTree().filter(function (node) {
      return node.employee.reportingManagerId == null && node.children.length === 0;
    });
  }
  branchPage = 1; leafPages: Record<number, number> = {};
  sourceId: number | null = null; targetId: number | null = null;
  bulkReview = signal<AdminEmployee[] | null>(null); bulkPage = 1;
  readonly year = new Date().getFullYear();
  // 注入已有员工接口，权限和循环关系仍由后台检查。
  // Reuse employee endpoints; permissions and reporting cycles remain checked by the backend.
  constructor(private readonly service: AdminEmployeeService) {}
  // 首次进入读取真实汇报关系。
  // Load real reporting relationships on entry.
  ngOnInit(): void { void this.load(); }
  // 首次进入显示全公司，刷新时保留有效的团队筛选和编辑选择。
  // Default to the entire company and retain valid team and employee selections on refresh.
  async load(): Promise<void> {
    this.loading.set(true); this.error.set('');
    try {
      const items = await firstValueFrom(this.service.employees());
      items.sort(function (a, b) { return a.fullName.localeCompare(b.fullName); });
      this.employees.set(items); this.loaded.set(true);
      if (this.focusId() != null && !this.employee(this.focusId())) this.focusId.set(null);
      if (!this.employee(this.selectedId())) this.selectedId.set(this.focusId());
      this.managerId = this.selected?.reportingManagerId ?? null;
      this.branchPage = Math.max(1, Math.min(this.branchPage, Math.ceil(this.children(this.focusId()).length / 2)));
    } catch (error) { this.error.set(this.errorText(error)); }
    finally { this.loading.set(false); }
  }
  // 通过员工 ID 取记录，空值不代表一位虚构的最高经理。
  // Look up employees by ID; null never represents an invented top manager.
  employee(id: number | null): AdminEmployee | undefined {
    for (const item of this.employees()) if (item.employeeId === id) return item;
    return undefined;
  }
  // 返回正在编辑的员工。
  // Return the employee currently selected for editing.
  get selected(): AdminEmployee | undefined { return this.employee(this.selectedId()); }
  // 返回组织图当前顶部的员工。
  // Return the employee at the top of the current chart view.
  get focused(): AdminEmployee | undefined { return this.employee(this.focusId()); }
  // 根据实际角色识别经理，不把 Admin 或职位名称当作经理权限。
  // Identify managers by assigned role, not Admin access or job title.
  isManager(employee: AdminEmployee): boolean {
    for (const role of employee.roles) if (role.roleName.trim().toUpperCase() === 'MANAGER') return true;
    return false;
  }
  // 返回直属下属，保留停用员工并在界面标明状态。
  // Return direct reports, retaining inactive employees with visible status labels.
  children(id: number | null): AdminEmployee[] {
    if (id == null) return [];
    const result: AdminEmployee[] = [];
    for (const item of this.employees()) if (item.reportingManagerId === id && item.employeeId !== id) result.push(item);
    return result;
  }
  // 检测异常汇报链，避免导入的循环数据造成无限遍历。
  // Detect invalid reporting chains so imported cycles cannot cause infinite traversal.
  hasLoop(id: number): boolean {
    const seen = new Set<number>(); let current = this.employee(id);
    while (current) {
      if (seen.has(current.employeeId)) return true;
      seen.add(current.employeeId); current = this.employee(current.reportingManagerId);
    }
    return false;
  }
  // 多个没有经理的员工分别作为根节点，缺失关联和循环数据也能被找到修正。
  // Keep separate roots for employees without managers and expose missing links or cycles for repair.
  get roots(): AdminEmployee[] {
    const result: AdminEmployee[] = [];
    for (const item of this.employees()) if (!this.employee(item.reportingManagerId) || this.hasLoop(item.employeeId)) result.push(item);
    return result;
  }
  // 顶层经理也可能没有直属经理，因此提醒不把所有根节点判定为错误。
  // Top-level managers may legitimately have no manager, so roots are not automatically errors.
  get missingManagers(): number {
    let count = 0;
    for (const item of this.employees()) if (item.isActive && item.reportingManagerId == null) count++;
    return count;
  }
  // 统计实际存在的异常链，作为数据修复提示。
  // Count broken reporting links and loops for a data-repair notice.
  get invalidLines(): number {
    let count = 0;
    for (const item of this.employees()) {
      const manager = this.employee(item.reportingManagerId);
      if (this.hasLoop(item.employeeId) || (item.reportingManagerId != null && (!manager || !this.isManager(manager) || (item.isActive && !manager.isActive)))) count++;
    }
    return count;
  }
  // 向上检查目标经理的链路，排除本人、下属、停用经理和循环链。
  // Walk the target manager's chain to exclude self, descendants, inactive managers and cycles.
  canAssign(employeeId: number, manager: AdminEmployee): boolean {
    if (!manager.isActive || !this.isManager(manager)) return false;
    const seen = new Set<number>(); let current: AdminEmployee | undefined = manager;
    while (current) {
      if (current.employeeId === employeeId || seen.has(current.employeeId)) return false;
      seen.add(current.employeeId); current = this.employee(current.reportingManagerId);
    }
    return true;
  }
  // 生成选中员工可用的直属经理选项。
  // Build valid reporting-manager options for the selected employee.
  get managerOptions(): AdminEmployee[] {
    const result: AdminEmployee[] = []; const id = this.selectedId();
    if (id == null) return result;
    for (const item of this.employees()) if (this.canAssign(id, item)) result.push(item);
    return result;
  }
  // 当前经理不再合法时仍显示原值，避免误以为已经清空。
  // Preserve an invalid current manager visibly instead of implying the relationship was cleared.
  get unavailableManager(): boolean {
    const id = this.selected?.reportingManagerId;
    if (id == null) return false;
    for (const option of this.managerOptions) if (option.employeeId === id) return false;
    return true;
  }
  // 点击员工卡片只选择记录，不会自动保存或改变汇报关系。
  // Clicking an employee selects the record without saving or changing reporting relationships.
  select(item: AdminEmployee): void {
    if (this.busy()) return;
    this.selectedId.set(item.employeeId); this.managerId = item.reportingManagerId; this.error.set(''); this.notice.set(''); this.managerEditor.set(true);
  }
  // 选择团队时查看该员工的下属；空值恢复完整公司架构。
  // Focus on one employee’s team, or restore the complete company when no employee is selected.
  focus(id: number | null): void {
    if (this.busy()) return;
    if (id == null) {
      this.focusId.set(null); this.branchPage = 1; this.leafPages = {}; return;
    }
    const item = this.employee(id); if (!item) return;
    this.focusId.set(id); this.branchPage = 1; this.leafPages = {}; this.selectedId.set(item.employeeId); this.managerId = item.reportingManagerId;
  }
  // 返回当前视图的上一级真实经理。
  // Return to the actual reporting manager above the current view.
  up(): void { this.focus(this.focused?.reportingManagerId ?? null); }
  // 同屏最多展示两个直属分支，以维持公司架构图的清晰连接线。
  // Show at most two direct branches per page to keep chart connectors readable.
  get branches(): AdminEmployee[] { return this.children(this.focusId()).slice((this.branchPage - 1) * 2, this.branchPage * 2); }
  // 每个分支的直属员工独立分页，避免宽表和内部滚动。
  // Paginate each branch's reports independently without wide tables or internal scrolling.
  leaves(id: number): AdminEmployee[] { const page = this.leafPages[id] ?? 1; return this.children(id).slice((page - 1) * 4, page * 4); }
  // 从姓名生成装饰性头像缩写。
  // Generate decorative avatar initials from the name.
  initials(name: string): string { const parts = name.trim().split(/\s+/); return (parts[0]?.[0] ?? '') + (parts.length > 1 ? parts[parts.length - 1][0] : ''); }
  // 保存前再次校验所选经理；写入成功后重新读取最新架构。
  // Validate the selected manager before saving, then reload the current hierarchy.
  async saveManager(): Promise<void> {
    const item = this.selected; if (!item || this.busy() || this.loading()) return;
    if (this.managerId === item.reportingManagerId) return;
    if (this.managerId != null) {
      const manager = this.employee(this.managerId);
      if (!manager || !this.canAssign(item.employeeId, manager)) { this.error.set('Choose an active manager outside this employee’s own reporting chain.'); return; }
    }
    this.busy.set(true); this.error.set(''); this.notice.set('');
    try {
      await firstValueFrom(this.service.manager(item.employeeId, this.managerId));
      this.managerEditor.set(false); await this.load(); this.notice.set('Reporting manager updated for ' + item.fullName + '.');
    } catch (error) { this.error.set(this.errorText(error)); }
    finally { this.busy.set(false); }
  }
  // 批量操作来源也包含有历史下属的停用经理，以支持交接。
  // Include inactive managers with historical reports as reassignment sources.
  get sources(): AdminEmployee[] {
    const result: AdminEmployee[] = [];
    for (const item of this.employees()) if (this.children(item.employeeId).length) result.push(item);
    return result;
  }
  // 批量目标必须对所有将被转移的直属员工合法。
  // A bulk target must be valid for every direct report being moved.
  get targets(): AdminEmployee[] {
    const result: AdminEmployee[] = []; const reports = this.children(this.sourceId);
    if (!reports.length) return result;
    for (const manager of this.employees()) {
      if (manager.employeeId === this.sourceId) continue;
      let valid = true;
      for (const item of reports) if (!this.canAssign(item.employeeId, manager)) { valid = false; break; }
      if (valid) result.push(manager);
    }
    return result;
  }
  // 更换批量来源时清除目标和旧确认内容。
  // Clear the destination and old confirmation when changing the bulk source.
  sourceChanged(): void { this.targetId = null; this.bulkReview.set(null); }
  // 先列出受影响人员，再允许用户确认批量保存。
  // List affected employees before allowing a confirmed bulk save.
  reviewBulk(): void {
    if (this.busy() || this.loading() || this.targetId == null) return;
    let valid = false; for (const item of this.targets) if (item.employeeId === this.targetId) valid = true;
    if (!valid) return;
    this.bulkPage = 1; this.bulkReview.set([...this.children(this.sourceId)]);
  }
  // 批量确认中的人员列表也采用页码翻页。
  // Use numbered pagination for the affected-employee confirmation list too.
  get reviewRows(): AdminEmployee[] { return this.reviewSort.apply(this.bulkReview() ?? []).slice((this.bulkPage - 1) * this.pageSize, this.bulkPage * this.pageSize); }
  // 写入前重新检查来源，逐条调用已有接口；出现失败时保留已完成结果并明确说明。
  // Recheck source relationships before using existing write endpoints; retain and report completed changes if one fails.
  async reassign(): Promise<void> {
    const reports = this.bulkReview(); const source = this.sourceId; const target = this.targetId;
    if (!reports?.length || source == null || target == null || this.busy()) return;
    this.busy.set(true); this.error.set(''); this.notice.set(''); let completed = 0; let failure = '';
    try {
      const fresh = await firstValueFrom(this.service.employees());
      const byId = new Map<number, AdminEmployee>(); for (const item of fresh) byId.set(item.employeeId, item);
      for (const item of reports) if (byId.get(item.employeeId)?.reportingManagerId !== source) throw new Error('Reporting lines changed. Review the refreshed team before trying again.');
      for (const item of reports) {
        try { await firstValueFrom(this.service.manager(item.employeeId, target)); completed++; }
        catch (error) { failure = item.fullName + ': ' + this.errorText(error); break; }
      }
    } catch (error) { failure = error instanceof HttpErrorResponse ? this.errorText(error) : error instanceof Error ? error.message : 'Unable to verify the current reporting lines.'; }
    this.bulkReview.set(null); await this.load(); this.busy.set(false);
    this.notice.set(completed + ' of ' + reports.length + ' reporting lines updated.');
    if (failure) this.error.set(failure + ' Completed changes remain saved; the remaining employees were not moved.');
  }
  // 转换接口错误为清晰的英文提示。
  // Convert API errors into clear English messages.
  errorText(error: unknown): string {
    if (error instanceof HttpErrorResponse) {
      if (error.status === 401) return 'Your session has expired. Please sign in again.';
      if (error.status === 0) return 'Cannot connect to the server. Please try again.';
      if (typeof error.error?.message === 'string') return error.error.message;
    }
    return 'The request could not be completed. Please try again.';
  }

}
