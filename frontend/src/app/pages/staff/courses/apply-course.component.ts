import { ListSort, SortValue, valueAt } from '../../../components/sorting/list-sort';
import { SortHeaderComponent } from '../../../components/sorting/sort-header.component';
import { LIST_PAGE_SIZE } from '../../../components/pagination/pagination.config';
import { RetryButtonComponent } from '../../../components/retry-button/retry-button.component';
import { PaginationComponent } from '../../../components/pagination/pagination.component';
import { Component, DestroyRef, ElementRef, OnInit, ViewChild, signal } from '@angular/core';
import { CurrencyPipe, DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { RouterLink } from '@angular/router';
import { CourseApplicationService } from '../../../services/course-application.service';
import { FormsModule } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { CourseService } from '../../../services/course.service';
import type { CourseCatalogue, CourseResponse, CourseFilterOption, CourseListRow } from '../../../models/course.model';

// 展示员工选课所需的课程及批次信息，并组合筛选。
// Display course and batch information needed by staff, with combined filters.
@Component({
  selector: 'app-apply-course',
  standalone: true,
  imports: [SortHeaderComponent, RetryButtonComponent, CurrencyPipe, DatePipe, FormsModule, PaginationComponent, RouterLink],
  templateUrl: './apply-course.component.html',
  styleUrl: './apply-course.component.scss'
})
export class ApplyCourseComponent implements OnInit {
  readonly listSort = new ListSort();

  readonly catalogue = signal<CourseCatalogue>({ courses: [], batches: [], categories: [], domains: [], providers: [] });
  readonly isLoading = signal(false);
  readonly errorMessage = signal('');
  readonly search = signal('');
  readonly categoryId = signal('');
  readonly domainId = signal('');
  readonly page = signal(1);
  readonly pageSize = LIST_PAGE_SIZE;
  readonly selected = signal<CourseListRow | null>(null);
  readonly details = signal<CourseListRow | null>(null);
  readonly submitting = signal(false);
  readonly submitError = signal('');
  readonly successMessage = signal('');
  readonly blockedBatches = signal<Set<number>>(new Set());
  justification = '';
  dissemination = '';
  @ViewChild('detailsDialog') private detailsDialog?: ElementRef<HTMLDialogElement>;
  @ViewChild('applicationDialog') private applicationDialog?: ElementRef<HTMLDialogElement>;

  // 注入课程 API 服务和销毁通知，以取消离开页面后尚未完成的请求。
  // Inject catalogue access and destruction notification to cancel unfinished requests when leaving the page.
  constructor(private readonly courses: CourseService, private readonly destroyRef: DestroyRef, private readonly applications: CourseApplicationService) {}

  // 进入页面时查询真实课程目录。
  // Load the real course catalogue when the page opens.
  ngOnInit(): void {
    this.loadCourses();
  }

  // 加载课程和关联名称；失败时显示重试入口，不将请求错误伪装为空列表。
  // Load courses and related names, exposing retry on failure instead of disguising errors as an empty list.
  loadCourses(): void {
    if (this.isLoading()) return;
    this.isLoading.set(true);
    this.errorMessage.set('');
    const page = this;
    this.courses.getCatalogue().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      // 保存真实数据，供表格和筛选选项共同使用。
      // Store real data for the table and filter options.
      next(data: CourseCatalogue): void {
        page.catalogue.set(data);
        page.page.set(1);
        page.isLoading.set(false);
      },
      // 保留可重试的错误状态。
      // Keep a recoverable error state.
      error(): void {
        page.isLoading.set(false);
        page.errorMessage.set('Unable to load courses. Please try again.');
      }
    });
  }

  // 没有开放批次或本页已提交的批次不能再次打开申请表。
  // Prevent opening unavailable batches or repeating submissions already attempted on this page.
  canApply(row: CourseListRow): boolean {
    return !!row.batch && row.batch.batchStatus === 'OPEN' && row.course.active
      && !this.submitting() && !this.blockedBatches().has(row.batch.batchId);
  }

  // 查看被点击批次的详情，不创建申请或扣减额度。
  // View the clicked batch without creating an application or reserving allowance.
  openDetails(row: CourseListRow): void {
    this.details.set(row);
    this.detailsDialog?.nativeElement.showModal();
  }

  // 关闭详情并清空选择，原生弹窗会将焦点还给课程名称按钮。
  // Close the details and clear selection; the native dialog restores focus to the course button.
  closeDetails(): void {
    this.detailsDialog?.nativeElement.close();
    this.details.set(null);
  }

  // Escape 与关闭按钮保持一致，避免留下过期的详情状态。
  // Keep Escape consistent with Close to avoid leaving stale detail state.
  onDetailsCancel(event: Event): void {
    event.preventDefault();
    this.closeDetails();
  }

  // 复用现有申请限制，先关闭详情再打开同一批次的申请表。
  // Reuse application restrictions and close details before opening the same batch's form.
  applyFromDetails(): void {
    const row = this.details();
    if (!row || !this.canApply(row)) return;
    this.closeDetails();
    this.openApplication(row);
  }

  // 点击列表按钮只打开表单，此时不写入数据或扣减额度。
  // Open the form without writing data or reserving allowance when the list button is clicked.
  openApplication(row: CourseListRow): void {
    if (!this.canApply(row)) return;
    this.selected.set(row);
    this.justification = '';
    this.dissemination = '';
    this.submitError.set('');
    this.applicationDialog?.nativeElement.showModal();
  }

  // 提交期间禁止关闭窗口，其他时候允许放弃尚未提交的内容。
  // Prevent closing during submission; otherwise allow discarding the unsent form.
  closeApplication(): void {
    if (this.submitting()) return;
    this.applicationDialog?.nativeElement.close();
    this.selected.set(null);
  }

  // Escape 与取消按钮采用相同规则，保持弹窗与选中记录同步。
  // Apply the same rules to Escape and Cancel, keeping dialog and selection state synchronized.
  onDialogCancel(event: Event): void {
    event.preventDefault();
    this.closeApplication();
  }

  // 校验文本后仅发送一次申请；费用和天数由后端重新核对并预占。
  // Validate text and submit once; the backend rechecks and reserves the fee and training days.
  submitApplication(): void {
    const row = this.selected();
    if (!row || !this.canApply(row) || !row.batch) return;
    const justification = this.justification.trim();
    const dissemination = this.dissemination.trim();
    if (!justification || this.justification.length > 255 || this.dissemination.length > 1000) {
      this.submitError.set('Enter an application reason (up to 255 characters) and keep work coverage within 1,000 characters.');
      return;
    }
    const batchId = row.batch.batchId;
    this.submitting.set(true);
    this.submitError.set('');
    this.successMessage.set('');
    const page = this;
    this.applications.submitApplication(batchId, justification, dissemination || null)
      .pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        // 仅在服务端确认成功后关闭窗口，提示用户前往申请列表查看审批状态。
        // Close only after server confirmation and direct the user to the application list for review status.
        next(result): void {
          page.blockedBatches.set(new Set([...page.blockedBatches(), batchId]));
          page.submitting.set(false);
          page.closeApplication();
          page.justification = '';
          page.dissemination = '';
          // 提交成功后重新读取人数，不在前端猜测并发报名数。
          // Refresh occupancy after success instead of guessing concurrent submissions locally.
          page.loadCourses();
          page.successMessage.set('Application #' + result.applicationId + ' submitted successfully. Your training allowance has been reserved.');
        },
        // 保留输入；网络或服务端错误可能已保存申请，因此不盲目重试该批次。
        // Preserve input; network or server failures may occur after saving, so never blindly retry that batch.
        error(error: HttpErrorResponse): void {
          page.submitting.set(false);
          if (error.status === 0 || error.status >= 500) {
            page.blockedBatches.set(new Set([...page.blockedBatches(), batchId]));
            page.submitError.set('Submission could not be confirmed. Check My Applications before trying again.');
          } else if (error.status === 401 || error.status === 403) {
            page.submitError.set('Your session or access could not be verified. Please sign in again.');
          } else {
            page.submitError.set(typeof error.error?.message === 'string' ? error.error.message
              : 'Unable to submit this application. Check your details and the latest course availability.');
          }
        }
      });
  }

  // 三项筛选取交集；名称忽略大小写，空选项代表不限制。
  // Intersect all three filters, ignoring name case and treating empty options as unrestricted.
  get filteredCourses(): CourseResponse[] {
    const result: CourseResponse[] = [];
    const keyword = this.search().trim().toLowerCase();
    for (const course of this.catalogue().courses) {
      if (!course.courseName.toLowerCase().includes(keyword)) continue;
      if (this.categoryId() && String(course.categoryId) !== this.categoryId()) continue;
      if (this.domainId() && String(course.domainId) !== this.domainId()) continue;
      result.push(course);
    }
    return result;
  }

  // 按开放批次展开课程，避免把某一期的日期或费用错误地用于其他期。
  // Expand courses by open batch so dates and fees are never incorrectly shared across offerings.
  get courseRows(): CourseListRow[] {
    const result: CourseListRow[] = [];
    for (const course of this.filteredCourses) {
      let hasBatch = false;
      for (const batch of this.catalogue().batches) {
        if (batch.courseId === course.courseId) {
          result.push({ key: 'batch-' + batch.batchId, course, batch });
          hasBatch = true;
        }
      }
      if (!hasBatch) result.push({ key: 'course-' + course.courseId, course, batch: null });
    }
    return result;
  }

  // 对批次记录分页，筛选变短时将页码限制到最后一页。
  // Paginate batch rows and clamp the page when filtering shortens the list.
  get currentPage(): number { return Math.min(this.page(), Math.max(1, Math.ceil(this.courseRows.length / this.pageSize))); }

  // 仅显示当前页五条记录，不使用列表滚动条。
  // Display only the current five rows without a list scrollbar.
  get visibleRows(): CourseListRow[] {
    const start = (this.currentPage - 1) * this.pageSize;
    return this.listSort.apply(this.courseRows, this.sortValue.bind(this)).slice(start, start + this.pageSize);
  }

  // 优先显示分类名称；参考数据缺失时保留明确的 ID 提示。
  // Prefer the category name and retain an explicit ID fallback if reference data is unavailable.
  categoryName(id: number): string {
    for (const item of this.catalogue().categories) {
      if (item.categoryId === id) return item.categoryName.replaceAll('_', ' ');
    }
    return 'Category #' + id;
  }

  // 显示领域名称，不把无法读取的领域误写成另一个名称。
  // Display the domain name without inventing a name for an unreadable domain.
  domainName(id: number): string {
    for (const item of this.catalogue().domains) {
      if (item.domainId === id) return item.domainName.replaceAll('_', ' ');
    }
    return 'Domain #' + id;
  }

  // 显示培训机构名称；停用而不可读取的机构仍保留其关联 ID。
  // Display provider names while retaining IDs for inactive, unreadable providers.
  providerName(id: number): string {
    for (const item of this.catalogue().providers) {
      if (item.providerId === id) return item.providerName;
    }
    return 'Provider #' + id;
  }

  // 筛选选项以当前课程中的关联值为准，因此每个选项都有对应课程。
  // Derive filter options from the catalogue so every option has a corresponding course.
  get categoryOptions(): CourseFilterOption[] {
    const result: CourseFilterOption[] = [];
    const seen = new Set<number>();
    for (const course of this.catalogue().courses) {
      if (!seen.has(course.categoryId)) {
        seen.add(course.categoryId);
        result.push({ id: course.categoryId, label: this.categoryName(course.categoryId) });
      }
    }
    return result;
  }

  // 包含课程实际引用的领域，即使该领域不在启用参考列表中也可按 ID 筛选。
  // Include every referenced domain, allowing ID filtering even outside the active reference list.
  get domainOptions(): CourseFilterOption[] {
    const result: CourseFilterOption[] = [];
    const seen = new Set<number>();
    for (const course of this.catalogue().courses) {
      if (!seen.has(course.domainId)) {
        seen.add(course.domainId);
        result.push({ id: course.domainId, label: this.domainName(course.domainId) });
      }
    }
    return result;
  }

  // 一次清空全部筛选，恢复当前可查看的课程目录。
  // Clear all filters and restore the visible course catalogue.
  clearFilters(): void {
    this.page.set(1);
    this.search.set('');
    this.categoryId.set('');
    this.domainId.set('');
  }

  // 按显示名称或真实数值排序，不按关联 ID 或格式化货币文本排序。
  // Sort displayed names or numeric values, not foreign IDs or formatted currency text.
  sortValue(row: CourseListRow, key: string): SortValue {
    if (key === 'domain') return this.domainName(row.course.domainId);
    if (key === 'category') return this.categoryName(row.course.categoryId);
    if (key === 'capacity') return row.batch ? [row.batch.enrolledCount, row.batch.batchSize] : null;
    return valueAt(row, key);
  }
}
