import { ListSort, SortValue, valueAt } from '../../../components/sorting/list-sort';
import { SortHeaderComponent } from '../../../components/sorting/sort-header.component';
import { AdminDialogComponent } from '../shared/admin-dialog.component';
import { LIST_PAGE_SIZE } from '../../../components/pagination/pagination.config';
import { EnglishDateInputComponent } from '../../../components/date-input/english-date-input.component';
import { Component, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { firstValueFrom, forkJoin } from 'rxjs';
import { PaginationComponent } from '../../../components/pagination/pagination.component';
import { AdminManagementService } from '../../../services/admin-management.service';
import type {
  CourseCatalogue,
  CourseResponse,
  CourseBatchResponse,
} from '../../../models/course.model';
import type { AdminApplication } from '../../../models/admin-management.model';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../../../environments/environment';
import { adminError, displayName, endDate } from '../shared/admin-format';

@Component({
  selector: 'app-admin-courses',
  standalone: true,
  imports: [SortHeaderComponent, AdminDialogComponent, EnglishDateInputComponent, CommonModule, FormsModule, PaginationComponent],
  templateUrl: './admin-courses.component.html',
  styleUrl: '../shared/admin-page.scss',
})
export class AdminCoursesComponent implements OnInit {
  readonly listSort = new ListSort();
  readonly batchSort = new ListSort();

  readonly pageSize = LIST_PAGE_SIZE;
  data = signal<CourseCatalogue | null>(null);
  applications = signal<AdminApplication[]>([]);
  loading = signal(false);
  busy = signal(false);
  error = signal('');
  notice = signal('');
  courseEditor = signal(false);
  batchEditor = signal(false);
  selectedId = signal<number | null>(null);
  courseId: number | null = null;
  batchId: number | null = null;
  courseForm = {
    courseName: '',
    categoryId: null as number | null,
    domainId: null as number | null,
    providerId: null as number | null,
  };
  batchForm = { startDate: '', startTime: '09:00', duration: 1, courseFee: 0, batchSize: 20 as number | null };
  search = '';
  category = '';
  domain = '';
  status = '';
  page = 1;
  batchPage = 1;
  readonly year = new Date().getFullYear();
  readonly display = displayName;
  readonly end = endDate;
  pending = signal<{ label: string; path: string; description: string } | null>(null);
  // 管理目录服务负责课程及批次请求，申请查询仅用于显示人数和编辑限制。
  // The catalogue service handles course and batch requests; application reads supply counts and edit constraints.
  constructor(
    private readonly api: AdminManagementService,
    private readonly http: HttpClient,
  ) {}
  // 进入页面读取目录和已授权的申请记录。
  // Load the catalogue and authorized application records on entry.
  ngOnInit(): void {
    void this.load();
  }
  // 读取全部状态，停用课程和取消批次不会从管理页消失。
  // Load every state so inactive courses and cancelled batches remain visible to Admin.
  async load(): Promise<void> {
    this.loading.set(true);
    this.error.set('');
    try {
      const data = await firstValueFrom(
        forkJoin({
          catalogue: this.api.catalogue(),
          applications: this.http.get<AdminApplication[]>(
            environment.apiBaseUrl + '/course-applications',
          ),
        }),
      );
      this.data.set(data.catalogue);
      this.applications.set(data.applications);
      this.page = Math.max(1, Math.min(this.page, Math.ceil(this.filtered.length / this.pageSize)));
      this.batchPage = Math.max(1, Math.min(this.batchPage, Math.ceil(this.batches.length / this.pageSize)));
    } catch (error) {
      this.error.set(adminError(error));
    } finally {
      this.loading.set(false);
    }
  }
  // 组合课程搜索、领域、分类与状态筛选。
  // Combine course search, domain, category and status filters.
  get filtered(): CourseResponse[] {
    const result: CourseResponse[] = [];
    for (const course of this.data()?.courses ?? []) {
      if (
        this.search &&
        !course.courseName.toLowerCase().includes(this.search.trim().toLowerCase())
      )
        continue;
      if (this.domain && String(course.domainId) !== this.domain) continue;
      if (this.category && String(course.categoryId) !== this.category) continue;
      if (this.status && course.active !== (this.status === 'active')) continue;
      result.push(course);
    }
    return result;
  }
  // 课程使用五条一页。
  // Paginate courses five at a time.
  get rows(): CourseResponse[] {
    return this.listSort.apply(this.filtered, this.courseSortValue.bind(this)).slice((this.page - 1) * this.pageSize, this.page * this.pageSize);
  }
  // 筛选变化从第一页开始。
  // Reset to the first page after filter changes.
  filterChanged(): void {
    this.page = 1;
  }
  // 根据 ID 解析关联名称。
  // Resolve associated names by ID.
  name(kind: 'domain' | 'category' | 'provider', id: number): string {
    if (kind === 'category') {
      for (const item of this.data()?.categories ?? [])
        if (item.categoryId === id) return displayName(item.categoryName);
    }
    if (kind === 'domain') {
      for (const item of this.data()?.domains ?? [])
        if (item.domainId === id) return displayName(item.domainName);
    }
    if (kind === 'provider') {
      for (const item of this.data()?.providers ?? [])
        if (item.providerId === id) return item.providerName;
    }
    return 'Unavailable';
  }
  // 返回当前展开的课程。
  // Return the course currently opened for batch maintenance.
  get selected(): CourseResponse | undefined {
    const id = this.selectedId();
    return this.data()?.courses.find(function (item) {
      return item.courseId === id;
    });
  }
  // 列出选中课程的所有批次。
  // List every batch of the selected course.
  get batches(): CourseBatchResponse[] {
    const id = this.selectedId();
    return (
      this.data()?.batches.filter(function (item) {
        return item.courseId === id;
      }) ?? []
    );
  }
  // 批次独立分页，每页五条。
  // Paginate batches independently, five per page.
  get batchRows(): CourseBatchResponse[] {
    return this.batchSort.apply(this.batches, this.batchSortValue.bind(this)).slice((this.batchPage - 1) * this.pageSize, this.batchPage * this.pageSize);
  }
  // 总览逐个列出批次的已选人数与上限，不把不同批次合并成一个容量。
  // List enrolled/maximum pairs per batch without merging separate batch capacities.
  batchSizeSummary(courseId: number): string {
    const pairs: string[] = [];
    for (const batch of this.data()?.batches ?? []) {
      if (batch.courseId === courseId) pairs.push(this.applicants(batch.batchId) + ' / ' + (batch.batchSize ?? '—'));
    }
    return pairs.length === 0 ? '—' : pairs.join('; ');
  }

  // 统计有效申请，撤回、取消和拒绝不算当前参与者。
  // Count current applicants, excluding withdrawn, cancelled and rejected requests.
  applicants(id: number): number {
    let count = 0;
    for (const app of this.applications())
      if (
        app.batchId === id &&
        ['APPLIED', 'UPDATED', 'APPROVED', 'COMPLETED'].includes(app.applicationStatus)
      )
        count++;
    return count;
  }
  // 有任何申请历史的批次不能再改安排和费用。
  // A batch with any application history cannot have its schedule or fee changed.
  hasHistory(id: number): boolean {
    for (const app of this.applications()) if (app.batchId === id) return true;
    return false;
  }
  // 复制可编辑课程字段，新增时不选择已停用的参考数据。
  // Copy editable course fields; creation does not preselect inactive reference data.
  editCourse(course: CourseResponse | null = null): void {
    this.notice.set('');
    this.courseId = course?.courseId ?? null;
    // 批次维护仅在课程编辑区域显示；切换课程时清除旧的批次表单。
    // Show batch maintenance only inside course editing and reset its form when switching courses.
    this.selectedId.set(this.courseId);
    this.batchPage = 1;
    this.batchEditor.set(false);
    this.courseForm = {
      courseName: course?.courseName ?? '',
      categoryId: course?.categoryId ?? null,
      domainId: course?.domainId ?? null,
      providerId: course?.providerId ?? null,
    };
    this.courseEditor.set(true);
    this.error.set('');
  }
  // 关闭课程弹窗时一并清除批次编辑状态，保留列表筛选和页码。
  // Close nested batch editing with the course dialog while preserving list filters and pagination.
  closeCourse(): void {
    if (this.busy()) return;
    this.batchEditor.set(false); this.courseEditor.set(false); this.error.set('');
  }
  // 课程保存成功后重新读取目录。
  // Reload the catalogue after saving a course.
  async saveCourse(): Promise<void> {
    if (this.busy()) return;
    this.busy.set(true);
    this.error.set('');
    try {
      await firstValueFrom(this.api.save('/courses', this.courseId, this.courseForm));
      this.courseEditor.set(false);
      this.notice.set('Course saved.');
      await this.load();
    } catch (error) {
      this.error.set(adminError(error));
    } finally {
      this.busy.set(false);
    }
  }
  // 直接检查分类枚举，不依赖页面显示文字。
  // Check the category enum directly rather than its display label.
  get internalBatch(): boolean {
    for (const category of this.data()?.categories ?? []) {
      if (category.categoryId === this.selected?.categoryId) return category.categoryName === 'INTERNAL';
    }
    return false;
  }
  // 批次使用已保存的课程分类，未保存的分类修改先通过课程接口确认。
  // Batch editing uses the saved category; confirm pending category changes through the course endpoint first.
  get categoryChanged(): boolean { return this.courseEditor() && this.selected != null && this.courseForm.categoryId !== this.selected.categoryId; }
  // 新增批次默认20人；编辑保留已保存上限，批次状态仍由后端控制。
  // Default new batches to 20 participants; edits retain saved limits and the backend controls status.
  editBatch(batch: CourseBatchResponse | null = null): void {
    this.batchId = batch?.batchId ?? null;
    this.batchForm = {
      startDate: batch?.startDate ?? '',
      startTime: batch?.startTime.slice(0, 5) ?? '09:00',
      duration: batch?.duration ?? 1,
      courseFee: this.internalBatch ? 0 : batch?.courseFee ?? 0,
      batchSize: batch ? batch.batchSize : 20,
    };
    this.batchEditor.set(true);
    this.error.set('');
  }
  // 日期跨度只接受内部半天或整数天，后端继续检查工作日及历史保护。
  // Accept an internal half-day or whole calendar span; the backend still checks working days and historical constraints.
  async saveBatch(): Promise<void> {
    if (this.busy() || !this.selected || this.categoryChanged) return;
    // 内部培训提交固定零费用，即使浏览器内表单值被更改也不发送其他金额。
    // Submit zero for internal training even if the in-memory form value was changed.
    if (this.internalBatch) this.batchForm.courseFee = 0;
    // 人数必须为正整数，服务端还会在事务内复核已占用名额。
    // Require a positive integer; the server also rechecks occupied seats within its transaction.
    if (!Number.isInteger(this.batchForm.batchSize) || this.batchForm.batchSize! < 1 || this.batchForm.batchSize! > 2147483647) {
      this.error.set('Maximum participants must be a positive integer up to 2147483647.');
      return;
    }
    const duration = this.batchForm.duration;
    const internal = this.name('category', this.selected.categoryId) === 'Internal Training';
    if (
      !(Number.isInteger(duration) && duration >= 1 && duration <= 366) &&
      !(internal && duration === 0.5)
    ) {
      this.error.set(
        'Duration must be a whole calendar span from 1 to 366 days. Only Internal Training allows 0.5 day.',
      );
      return;
    }
    if (
      Math.abs(this.batchForm.courseFee * 100 - Math.round(this.batchForm.courseFee * 100)) >
      0.000001
    ) {
      this.error.set('Course fee allows at most two decimal places.');
      return;
    }
    this.busy.set(true);
    this.error.set('');
    this.notice.set('');
    try {
      const saved = await firstValueFrom(
        this.api.save(
          this.batchId == null
            ? '/courses/' + this.selected.courseId + '/batches'
            : '/course-batches',
          this.batchId,
          this.batchForm,
        ),
      );
      // 旧服务可能忽略新字段仍返回成功；只有确认保存的上限后才显示成功。
      // Older servers may ignore new fields and still return success; confirm capacity before reporting success.
      const confirmed = saved as Partial<CourseBatchResponse> | null;
      if (!confirmed || confirmed.batchSize !== this.batchForm.batchSize) {
        this.error.set('The server did not confirm the batch size. Restart the backend and reload the page before saving again.');
        return;
      }
      this.batchEditor.set(false);
      this.notice.set('Batch saved.');
      await this.load();
    } catch (error) {
      this.error.set(adminError(error));
    } finally {
      this.busy.set(false);
    }
  }
  // 课程启停保留所有历史记录。
  // Activating or deactivating courses retains all historical records.
  toggle(course: CourseResponse): void {
    const action = course.active ? 'deactivate' : 'activate';
    this.pending.set({
      label: displayName(action) + ' ' + course.courseName,
      path: '/courses/' + course.courseId + '/' + action,
      description: 'Existing course and application history will be retained.',
    });
  }
  // 取消批次可能取消关联申请并返还额度，先明确提示再确认。
  // Cancelling a batch may cancel linked applications and restore allowances; explain this before confirmation.
  batchAction(batch: CourseBatchResponse, action: string): void {
    this.pending.set({
      label: displayName(action) + ' batch #' + batch.batchId,
      path: '/course-batches/' + batch.batchId + '/' + action,
      description:
        action === 'cancel'
          ? 'This cancels the batch and eligible linked applications. The server restores their reserved allowance and protects completed or claimed records.'
          : 'This changes whether new course applications are accepted.',
    });
  }
  // 用户确认后才执行批次或课程动作。
  // Execute a batch or course action only after confirmation.
  async confirm(): Promise<void> {
    const action = this.pending();
    if (!action || this.busy()) return;
    this.busy.set(true);
    this.error.set('');
    try {
      await firstValueFrom(this.api.action(action.path));
      this.pending.set(null);
      this.notice.set('Changes saved.');
      await this.load();
    } catch (error) {
      this.error.set(adminError(error));
    } finally {
      this.busy.set(false);
    }
  }

  // 按显示名称或真实数值排序，不按关联 ID 或格式化货币文本排序。
  // Sort displayed names or numeric values, not foreign IDs or formatted currency text.
  courseSortValue(row: CourseResponse, key: string): SortValue {
    if (key === 'domain') return this.name('domain', row.domainId);
    if (key === 'category') return this.name('category', row.categoryId);
    if (key === 'provider') return this.name('provider', row.providerId);
    if (key === 'status') return row.active ? 'Active' : 'Inactive';
    return valueAt(row, key);
  }

  // 结束日期使用现有日历跨度算法，人数先按已选人数再按上限比较。
  // Reuse the existing calendar-span end date; compare enrollment before capacity.
  batchSortValue(row: CourseBatchResponse, key: string): SortValue {
    if (key === 'end') return this.end(row.startDate, row.duration);
    if (key === 'capacity') return [this.applicants(row.batchId), row.batchSize];
    return valueAt(row, key);
  }
}
