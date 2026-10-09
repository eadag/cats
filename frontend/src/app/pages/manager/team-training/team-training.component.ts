import { IconComponent } from '../../../components/icon/icon.component';
import { ManagerReportsComponent } from '../reports/manager-reports.component';
import { ListSort } from '../../../components/sorting/list-sort';
import { SortHeaderComponent } from '../../../components/sorting/sort-header.component';
import { LIST_PAGE_SIZE } from '../../../components/pagination/pagination.config';
import { RetryButtonComponent } from '../../../components/retry-button/retry-button.component';
import { Component, DestroyRef, ElementRef, ViewChild, inject, signal } from '@angular/core';
import { CurrencyPipe, DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subscription } from 'rxjs';
import { PaginationComponent } from '../../../components/pagination/pagination.component';
import { TeamTrainingService } from '../../../services/team-training.service';
import type { TeamMemberTraining, TeamTrainingOverview, TeamTrainingDetail, TeamTrainingRecord } from '../../../models/team-training.model';

@Component({
  selector: 'app-team-training', standalone: true,
  imports: [IconComponent, ManagerReportsComponent, SortHeaderComponent, RetryButtonComponent, CurrencyPipe, DatePipe, FormsModule, PaginationComponent],
  templateUrl: './team-training.component.html', styleUrl: './team-training.component.scss'
})
export class TeamTrainingComponent {
  section: 'members' | 'reports' = 'members';
  readonly memberSort = new ListSort('fullName');
  readonly recordSort = new ListSort('startDate', 'descending');

  private readonly service = inject(TeamTrainingService);
  private readonly destroyRef = inject(DestroyRef);
  private detailRequest?: Subscription;
  @ViewChild('courseDialog') private courseDialog?: ElementRef<HTMLDialogElement>;
  readonly overview = signal<TeamTrainingOverview | null>(null);
  readonly detail = signal<TeamTrainingDetail | null>(null);
  readonly selectedMember = signal<TeamMemberTraining | null>(null);
  readonly selectedCourse = signal<TeamTrainingRecord | null>(null);
  readonly loading = signal(false);
  readonly detailLoading = signal(false);
  readonly error = signal('');
  readonly detailError = signal('');
  readonly employeeSearch = signal('');
  readonly courseSearch = signal('');
  readonly courseStatus = signal('');
  readonly employeePage = signal(1);
  readonly coursePage = signal(1);
  readonly pageSize = LIST_PAGE_SIZE;

  // 页面首次打开时只读取员工列表，不预加载每名员工的培训明细。
  // Load the employee list on entry without preloading every employee's training details.
  constructor() { this.load(); }

  // 加载失败与空团队分开显示，不能将未知余额伪装成零。
  // Distinguish failed reads from an empty team and never disguise unknown balances as zero.
  load(): void {
    if (this.loading()) return;
    this.back();
    this.loading.set(true); this.error.set(''); this.overview.set(null);
    const page = this;
    this.service.getTeam().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: function (data) { page.overview.set(data); page.loading.set(false); },
      error: function (error: HttpErrorResponse) { page.loading.set(false); page.error.set(error.status === 403 ? 'You do not have permission to view this team.' : 'Unable to load your team. Please try again.'); }
    });
  }

  // 按姓名搜索，按姓名及员工 ID 稳定排序，不按是否上过课过滤员工。
  // Search by name and sort stably by name and employee ID, without excluding employees lacking courses.
  get filteredMembers(): TeamMemberTraining[] {
    const keyword = this.employeeSearch().trim().toLowerCase(); const rows: TeamMemberTraining[] = [];
    for (const member of this.overview()?.members ?? []) if ((member.employeeNumber + " " + member.fullName).toLowerCase().includes(keyword)) rows.push(member);
    return rows.sort(function (a, b) { return a.fullName.localeCompare(b.fullName) || a.employeeId - b.employeeId; });
  }

  // 员工列表缩短时限制页码，避免空白的越界页。
  // Clamp the employee page when the filtered list shrinks.
  get currentEmployeePage(): number { return Math.max(1, Math.min(this.employeePage(), Math.ceil(this.filteredMembers.length / this.pageSize) || 1)); }

  // 员工列表每页最多五条，使用已有的编号分页组件。
  // Show at most five employees per page using the existing numbered pager.
  get visibleMembers(): TeamMemberTraining[] { const start = (this.currentEmployeePage - 1) * this.pageSize; return this.memberSort.apply(this.filteredMembers).slice(start, start + this.pageSize); }

  // 在员工行下方展开详情；再次点击收起，同一时间只展开一名员工。
  // Expand details beneath the employee row; toggle to collapse and keep only one employee open.
  openMember(member: TeamMemberTraining): void {
    if (this.loading() || this.error()) return;
    if (this.selectedMember()?.employeeId === member.employeeId) { this.back(); return; }
    this.closeCourse();
    this.selectedMember.set(member); this.courseSearch.set(''); this.courseStatus.set(''); this.coursePage.set(1);
    this.loadDetail();
  }

  // 每次切换员工都取消旧请求；不能让晚到的响应显示另一个人的资料。
  // Cancel previous employee requests so a late response cannot display another person's data.
  loadDetail(): void {
    const member = this.selectedMember(); if (!member) return;
    this.detailRequest?.unsubscribe(); this.detail.set(null); this.detailLoading.set(true); this.detailError.set('');
    const page = this;
    this.detailRequest = this.service.getEmployee(member.employeeId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: function (data) {
        if (data.member.employeeId !== member.employeeId) { page.detailLoading.set(false); page.detailError.set('Employee details could not be verified. Please reload.'); return; }
        page.detail.set(data); page.detailLoading.set(false);
      },
      error: function (error: HttpErrorResponse) {
        page.detailLoading.set(false);
        page.detailError.set(error.status === 403 ? 'This employee is no longer available in your direct team.' : error.status === 404 ? 'This employee could not be found.' : 'Unable to load training records. Please try again.');
      }
    });
  }

  // 收起详情并取消请求，保留外层列表的页码及搜索条件。
  // Collapse details and cancel pending requests while preserving the outer list filters and page.
  back(): void {
    this.detailRequest?.unsubscribe(); this.closeCourse(); this.selectedMember.set(null); this.detail.set(null);
    this.detailLoading.set(false); this.detailError.set('');
  }

  // 只展示已批准与已完成课程；全部状态仅指这两类，课程日期结束不自动标为完成。
  // Show only approved and completed training; All Statuses refers to these two states and elapsed dates never imply completion.
  get filteredRecords(): TeamTrainingRecord[] {
    const rows: TeamTrainingRecord[] = []; const keyword = this.courseSearch().trim().toLowerCase();
    for (const record of this.detail()?.records ?? []) {
      if (record.status !== 'APPROVED' && record.status !== 'COMPLETED') continue;
      if (this.courseStatus() && record.status !== this.courseStatus()) continue;
      if ((record.courseCode + " " + record.applicationNumber + " " + record.courseName).toLowerCase().includes(keyword)) rows.push(record);
    }
    return rows.sort(function (a, b) { return b.startDate.localeCompare(a.startDate) || b.applicationId - a.applicationId; });
  }

  // 员工培训记录独立分页，不影响外层员工列表。
  // Paginate employee training independently of the outer employee list.
  get currentCoursePage(): number { return Math.max(1, Math.min(this.coursePage(), Math.ceil(this.filteredRecords.length / this.pageSize) || 1)); }

  // 仅显示本页培训记录，不创建上下滚动的列表区域。
  // Display the current training page without a vertically scrolling list region.
  get visibleRecords(): TeamTrainingRecord[] { const start = (this.currentCoursePage - 1) * this.pageSize; return this.recordSort.apply(this.filteredRecords).slice(start, start + this.pageSize); }

  // 用姓名首字母显示员工头像，不需要上传头像文件。
  // Display employee initials without requiring an uploaded avatar.
  initials(name: string): string {
    const parts = name.trim().split(/\s+/);
    return ((parts[0]?.[0] ?? '') + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase();
  }

  // 将固定枚举转换为英文可读名称。
  // Format fixed enum values into readable English labels.
  label(value: string): string { return value.replaceAll('_', ' ').toLowerCase().replace(/(^| )\w/g, function (letter) { return letter.toUpperCase(); }); }

  // 培训明细只读；已完成课程额外展示反馈和完成登记时间。
  // Open read-only training details, including feedback and completion registration time for completed courses.
  openCourse(record: TeamTrainingRecord): void {
    if (this.detailLoading() || this.detailError()) return;
    this.selectedCourse.set(record); this.courseDialog?.nativeElement.showModal();
  }

  // 关闭详情窗口，不修改申请或员工余额。
  // Close the detail dialog without changing applications or employee balances.
  closeCourse(): void { this.courseDialog?.nativeElement.close(); this.selectedCourse.set(null); }

  // Escape 与关闭按钮统一清理窗口状态。
  // Use the same state cleanup for Escape and the close button.
  onCancel(event: Event): void { event.preventDefault(); this.closeCourse(); }
}
