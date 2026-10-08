import { CourseLevelComponent } from '../../../components/course-level/course-level.component';
import { courseCover, defaultCourseCover } from '../../../models/course-cover';
import { ListSort, SortValue, valueAt } from '../../../components/sorting/list-sort';
import { SortHeaderComponent } from '../../../components/sorting/sort-header.component';
import { AdminDialogComponent } from '../shared/admin-dialog.component';
import { LIST_PAGE_SIZE } from '../../../components/pagination/pagination.config';
import { EnglishDateInputComponent } from '../../../components/date-input/english-date-input.component';
import { Component, OnInit, OnDestroy, signal } from '@angular/core';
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
  imports: [CourseLevelComponent, SortHeaderComponent, AdminDialogComponent, EnglishDateInputComponent, CommonModule, FormsModule, PaginationComponent],
  templateUrl: './admin-courses.component.html',
  styleUrls: ['../shared/admin-page.scss', './course-presentation.scss'],
})
export class AdminCoursesComponent implements OnInit, OnDestroy {
  readonly listSort = new ListSort('courseId');
  readonly batchSort = new ListSort('startDate');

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
    duration: 1 as number | null,
    courseFee: null as number | null,
    courseName: '',
    description: '',
    difficulty: null as 'BASIC' | 'INTERMEDIATE' | 'ADVANCED' | null,
    standardTrainingDays: null as number | null,
    categoryId: null as number | null,
    domainId: null as number | null,
    providerId: null as number | null,
  };
  imageFile: File | null = null;
  imagePreview = '';
  removeImage = false;
  private objectUrl = '';
  batchForm = { startDate: '', startTime: '09:00', batchSize: 20 as number | null };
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
        !(course.courseCode + " " + course.courseName).toLowerCase().includes(this.search.trim().toLowerCase())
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
    this.resetImage();
    this.imagePreview = course ? courseCover(course) : '/images/courses/teamwork.jpg';
    this.courseForm = {
      description: course?.description ?? '',
      difficulty: course?.difficulty ?? null,
      standardTrainingDays: course?.standardTrainingDays ?? null,
      courseName: course?.courseName ?? '',
      courseFee: course?.courseFee ?? null,
      duration: course?.duration ?? 1,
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
    this.batchEditor.set(false); this.courseEditor.set(false); this.error.set(''); this.resetImage();
  }
  // 课程保存成功后重新读取目录。
  // Reload the catalogue after saving a course.
  async saveCourse(): Promise<void> {
    if (this.busy()) return;
    if (this.internalCourse) this.courseForm.courseFee = 0;
    const fee = this.courseForm.courseFee;
    if (fee == null || !Number.isFinite(fee) || fee < 0 || fee > 99999999.99 ||
        (!this.internalCourse && fee <= 0) || Math.abs(fee * 100 - Math.round(fee * 100)) > 0.000001) {
      this.error.set('Enter a valid course fee with at most two decimal places. Paid courses require a positive fee.');
      return;
    }
    const duration = this.courseForm.duration;
    if (duration == null || !Number.isFinite(duration) || duration < (this.internalCourse ? 0.5 : 1)
        || duration > 366 || !Number.isInteger(duration * (this.internalCourse ? 2 : 1))) {
      this.error.set('Duration must be 1–366 whole calendar days. Only Internal Training permits half-day increments, including 0.5, 1.5 and 2.5.');
      return;
    }
    this.busy.set(true);
    this.error.set('');
    try {
      const saved = await firstValueFrom(this.api.save('/courses', this.courseId, this.courseForm)) as CourseResponse;
      this.courseId = saved.courseId;
      this.selectedId.set(saved.courseId);
      try {
        if (this.imageFile) {
          const form = new FormData(); form.append('image', this.imageFile);
          await firstValueFrom(this.http.put(environment.apiBaseUrl + '/courses/' + saved.courseId + '/image', form));
        } else if (this.removeImage) {
          await firstValueFrom(this.http.delete(environment.apiBaseUrl + '/courses/' + saved.courseId + '/image'));
        }
      } catch (error) {
        await this.load();
        this.error.set('Course details were saved, but the cover change failed. ' + adminError(error) + ' Save again to retry the cover.');
        return;
      }
      this.resetImage();
      this.courseEditor.set(false);
      this.notice.set('Course saved.');
      await this.load();
    } catch (error) {
      this.error.set(adminError(error));
    } finally {
      this.busy.set(false);
    }
  }
  // 预览计算与后端规则一致，最终等级以服务器返回为准。
  // Preview the backend rule; the server remains authoritative for the saved level.
  get previewLevel(): number | null {
    const form = this.courseForm;
    if (!form.difficulty || !form.standardTrainingDays) return null;
    const difficulty = { BASIC: 1, INTERMEDIATE: 2, ADVANCED: 3 }[form.difficulty];
    return difficulty + (form.standardTrainingDays <= 1 ? 1 : form.standardTrainingDays <= 3 ? 2 : 3) - 1;
  }

  // 仅预览选中的图片，保存课程时再上传。
  // Preview a chosen image locally and upload only when saving the course.
  chooseImage(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    if (!['image/png', 'image/jpeg'].includes(file.type) || file.size > 5 * 1024 * 1024) {
      this.error.set('Choose a PNG or JPEG image up to 5 MB.'); input.value = ''; return;
    }
    this.resetImage(); this.imageFile = file;
    this.objectUrl = URL.createObjectURL(file); this.imagePreview = this.objectUrl;
    this.error.set('');
  }

  // 标记移除，只有按保存才会删除服务器上的图片。
  // Mark removal without deleting the server cover until Save is pressed.
  clearImage(): void {
    this.resetImage(); this.removeImage = true;
    this.imagePreview = this.selected ? defaultCourseCover(this.selected) : '/images/courses/teamwork.jpg';
  }

  // 释放临时预览 URL，不改变已保存的课程。
  // Release temporary preview URLs without changing the saved course.
  private resetImage(): void {
    if (this.objectUrl) URL.revokeObjectURL(this.objectUrl);
    this.objectUrl = ''; this.imageFile = null; this.removeImage = false;
  }

  // 离开页面时回收浏览器预览资源。
  // Release browser preview resources when leaving the page.
  ngOnDestroy(): void { this.resetImage(); }

  // 课程表单决定统一费用；批次编辑使用已保存的课程数据。
  // The course form owns the shared price; batch edits use the saved course data.
  get internalCourse(): boolean {
    for (const category of this.data()?.categories ?? []) {
      if (category.categoryId === this.courseForm.categoryId) return category.categoryName === 'INTERNAL';
    }
    return false;
  }

  // 切换为内部培训立即归零，切回收费类别后允许重新输入。
  // Reset to zero for Internal Training and allow entry again for paid categories.
  onCourseCategoryChange(): void {
    if (this.internalCourse) this.courseForm.courseFee = 0;
  }

  // 任何批次有申请历史时，整门课程的费用与分类保持不变。
  // Any batch application history protects the course-wide price and category.
  get courseHasHistory(): boolean {
    for (const batch of this.batches) if (this.hasHistory(batch.batchId)) return true;
    return false;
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
  get categoryChanged(): boolean { return this.courseEditor() && this.selected != null && (this.courseForm.categoryId !== this.selected.categoryId || this.courseForm.courseFee !== this.selected.courseFee || this.courseForm.duration !== this.selected.duration); }
  // 新增批次默认20人；编辑保留已保存上限，批次状态仍由后端控制。
  // Default new batches to 20 participants; edits retain saved limits and the backend controls status.
  editBatch(batch: CourseBatchResponse | null = null): void {
    this.batchId = batch?.batchId ?? null;
    this.batchForm = {
      startDate: batch?.startDate ?? '',
      startTime: batch?.startTime.slice(0, 5) ?? '09:00',
      batchSize: batch ? batch.batchSize : 20,
    };
    this.batchEditor.set(true);
    this.error.set('');
  }
  // 批次只提交开始日期、时间与人数上限，时长由课程统一提供。
  // Submit only the batch start date, time and capacity; Course supplies the shared duration.
  async saveBatch(): Promise<void> {
    if (this.busy() || !this.selected || this.categoryChanged) return;
    // 人数必须为正整数，服务端还会在事务内复核已占用名额。
    // Require a positive integer; the server also rechecks occupied seats within its transaction.
    if (!Number.isInteger(this.batchForm.batchSize) || this.batchForm.batchSize! < 1 || this.batchForm.batchSize! > 2147483647) {
      this.error.set('Maximum participants must be a positive integer up to 2147483647.');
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
