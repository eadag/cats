import { ValidateFormDirective, ValidationFieldDirective } from '../../../directives/validate-form.directive';
import { IconComponent } from '../../../components/icon/icon.component';
import { ListSort, SortValue, valueAt } from '../../../components/sorting/list-sort';
import { CourseRatingComponent } from '../../../components/course-rating/course-rating.component';
import { CourseLevelComponent } from '../../../components/course-level/course-level.component';
import { courseCover, defaultCourseCover } from '../../../models/course-cover';
import { RetryButtonComponent } from '../../../components/retry-button/retry-button.component';
import { PaginationComponent } from '../../../components/pagination/pagination.component';
import { Component, DestroyRef, ElementRef, OnInit, ViewChild, signal } from '@angular/core';
import { CurrencyPipe, DatePipe, TitleCasePipe, ViewportScroller } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { combineLatest, Subscription } from 'rxjs';
import type { CourseReview } from '../../../models/course-review.model';
import { ApplyCourseState } from './apply-course-state';
import { CourseApplicationService } from '../../../services/course-application.service';
import { FormsModule } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { CourseService } from '../../../services/course.service';
import type { CourseCatalogue, CourseResponse, CourseFilterOption, CourseListRow, TrainingProviderResponse } from '../../../models/course.model';

// 展示员工选课所需的课程及批次信息，并组合筛选。
// Display course and batch information needed by staff, with combined filters.
@Component({
  selector: 'app-apply-course',
  standalone: true,
  imports: [ValidateFormDirective, ValidationFieldDirective, IconComponent, CourseRatingComponent, CourseLevelComponent, RetryButtonComponent, CurrencyPipe, DatePipe, TitleCasePipe, FormsModule, PaginationComponent, RouterLink],
  templateUrl: './apply-course.component.html',
  styleUrl: './apply-course.component.scss'
})
export class ApplyCourseComponent implements OnInit {
  readonly listSort = new ListSort('course.courseId');
  @ViewChild('providerDialog') private providerDialog?: ElementRef<HTMLDialogElement>;
  readonly providerDetails = signal<TrainingProviderResponse | null>(null);

  readonly catalogue = signal<CourseCatalogue>({ courses: [], batches: [], categories: [], domains: [], providers: [] });
  readonly isLoading = signal(false);
  readonly errorMessage = signal('');
  readonly search = signal('');
  readonly categoryId = signal('');
  readonly domainId = signal('');
  readonly page = signal(1);
  // 卡片每页九门课程；其他表格仍沿用原分页标准。
  // Show nine courses per card page; other tables retain their existing pagination.
  readonly pageSize = 9;
  readonly cover = courseCover;
  readonly selected = signal<CourseListRow | null>(null);
  readonly details = signal<CourseListRow | null>(null);
  readonly submitting = signal(false);
  readonly submitError = signal('');
  readonly successMessage;
  readonly blockedBatches;
  readonly submittedBatchId;
  readonly view = signal<'catalogue' | 'details' | 'application'>('catalogue');
  readonly unavailable = signal(false);
  readonly reviews = signal<CourseReview[]>([]);
  readonly reviewPage = signal(1);
  readonly reviewTotal = signal(0);
  readonly reviewsLoading = signal(false);
  readonly reviewsError = signal('');
  private reviewsCourseId: number | null = null;
  private reviewsRequest?: Subscription;
  justification = '';
  dissemination = '';

  // 注入课程 API 服务和销毁通知，以取消离开页面后尚未完成的请求。
  // Inject catalogue access and destruction notification to cancel unfinished requests when leaving the page.
  constructor(private readonly courses: CourseService, private readonly destroyRef: DestroyRef,
    private readonly applications: CourseApplicationService, private readonly route: ActivatedRoute,
    private readonly router: Router, state: ApplyCourseState, private readonly scroll: ViewportScroller) {
    this.successMessage = state.successMessage;
    this.blockedBatches = state.blockedBatches;
    this.submittedBatchId = state.submittedBatchId;
  }

  // 进入页面时查询真实课程目录。
  // Load the real course catalogue when the page opens.
  ngOnInit(): void {
    const page = this;
    combineLatest([this.route.paramMap, this.route.queryParamMap]).pipe(takeUntilDestroyed(this.destroyRef)).subscribe(function () {
      page.restoreRoute();
    });
    this.scroll.scrollToPosition([0, 0]);
    this.loadCourses();
  }

  // 从网址恢复筛选、页码和批次，支持刷新及浏览器前进后退。
  // Restore filters, pagination and the selected batch from the URL, including refresh and browser history.
  private restoreRoute(): void {
    const query = this.route.snapshot.queryParamMap;
    this.search.set(query.get('search') ?? '');
    this.categoryId.set(query.get('category') ?? '');
    this.domainId.set(query.get('domain') ?? '');
    const number = Number(query.get('page'));
    this.page.set(Number.isSafeInteger(number) && number > 0 ? number : 1);
    const sort = query.get('sort') ?? '';
    this.listSort.key.set(['course.courseId', 'course.courseName', 'price', 'gems'].includes(sort) ? sort : 'course.courseId');
    this.listSort.direction.set(query.get('direction') === 'descending' ? 'descending' : 'ascending');
    const id = this.route.snapshot.paramMap.get('courseId');
    this.view.set(!id ? 'catalogue' : this.route.snapshot.data['applicationForm'] ? 'application' : 'details');
    this.resolveCourse();
  }

  // 只根据当前目录解析课程及其开放批次，不信任网址传入的跨课程批次编号。
  // Resolve the course and its open batches from the catalogue, rejecting unrelated batch IDs in the URL.
  private resolveCourse(): void {
    if (this.view() === 'catalogue') return;
    const id = Number(this.route.snapshot.paramMap.get('courseId'));
    const course = this.catalogue().courses.find(function (item) { return item.courseId === id; });
    this.unavailable.set(!course);
    this.details.set(null);
    this.selected.set(null);
    if (!course) return;
    const batches = this.batchesFor(course);
    const requestedBatch = this.route.snapshot.queryParamMap.get('batch');
    const batch = requestedBatch === null ? batches[0] : batches.find(function (item) { return item.batchId === Number(requestedBatch); });
    const row = { key: 'course-' + course.courseId, course, batch: batch ?? null };
    this.details.set(row);
    if (this.view() === 'application' && !(this.successMessage() && this.submittedBatchId() === row.batch?.batchId)) this.selected.set(row);
    if (this.view() === 'details' && this.reviewsCourseId !== course.courseId) {
      this.reviewsCourseId = course.courseId;
      this.loadReviews(1);
    }
  }

  // 每次翻页取消旧请求，避免快速切换课程时展示上一门课的评价。
  // Cancel earlier requests on paging so a course switch cannot display stale reviews.
  loadReviews(number: number): void {
    const row = this.details();
    if (!row || this.view() !== 'details') return;
    this.reviewsRequest?.unsubscribe();
    this.reviewPage.set(number); this.reviews.set([]); this.reviewsError.set(''); this.reviewsLoading.set(true);
    if (number === 1) this.reviewTotal.set(0);
    const page = this;
    this.reviewsRequest = this.courses.getReviews(row.course.courseId, number)
      .pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next(result): void {
          page.reviews.set(result.items); page.reviewTotal.set(result.totalItems);
          page.reviewPage.set(result.page); page.reviewsLoading.set(false);
        },
        error(): void { page.reviewsLoading.set(false); page.reviewsError.set('Unable to load course reviews. Please try again.'); }
      });
  }

  // 详情仅决定能否进入申请页，具体批次选择与提交校验留在申请页。
  // Details only gates entry to the form; batch selection and submission checks belong on the form page.
  canOpenApplication(row: CourseListRow): boolean {
    return row.course.active && !this.submitting() && this.batchesFor(row.course).length > 0;
  }

  // 跳转携带列表筛选和排序，返回时仍显示原来的课程页。
  // Carry catalogue filters and sorting through navigation so Back restores the original course page.
  private listQuery() {
    return { search: this.search() || null, category: this.categoryId() || null, domain: this.domainId() || null,
      page: this.page() > 1 ? this.page() : null, sort: this.listSort.key() || null,
      direction: this.listSort.direction() === 'descending' ? 'descending' : null };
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
        page.resolveCourse();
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

  // 开放且未满员的批次才能提交；已提交或结果不确定的批次不可重复提交。
  // Submit only open batches with capacity; block repeat submissions after success or uncertain outcomes.
  canApply(row: CourseListRow): boolean {
    return !!row.batch && row.batch.batchStatus === 'OPEN' && row.course.active
      && row.batch.enrolledCount < row.batch.batchSize
      && !this.submitting() && !this.blockedBatches().has(row.batch.batchId);
  }

  // 先保存列表网址，再进入独立详情页；浏览器 Back 同样保留筛选和页码。
  // Save the catalogue URL before opening the detail page so browser Back also preserves filters and pagination.
  async openDetails(row: CourseListRow): Promise<void> {
    const queryParams = this.listQuery();
    await this.router.navigate(['/staff/apply-course'], { queryParams, replaceUrl: true });
    await this.router.navigate(['/staff/apply-course', row.course.courseId], { queryParams });
  }

  // 详情返回课程列表，申请表返回课程详情并在网址保留批次；提交过程中避免误离开。
  // Return to the catalogue or course details while retaining the batch in the URL; block Back during submission.
  back(): void {
    if (this.submitting()) return;
    const row = this.details();
    if (this.view() === 'application' && row) {
      void this.router.navigate(['/staff/apply-course', row.course.courseId],
        { queryParams: { ...this.listQuery(), batch: row.batch?.batchId ?? null } });
    } else {
      void this.router.navigate(['/staff/apply-course'], { queryParams: this.listQuery() });
    }
  }

  // Apply 仅打开独立申请表，查看课程和填写表单不会扣减额度。
  // Apply opens a dedicated form page; viewing a course or filling the form never reserves allowance.
  applyFromDetails(): void {
    const row = this.details();
    if (row) this.openApplication(row);
  }

  // 申请页面的网址携带已选批次，刷新后仍能恢复相同课程与批次。
  // Include the chosen batch in the application URL so refresh restores the same course and batch.
  openApplication(row: CourseListRow): void {
    if (!this.canOpenApplication(row)) return;
    this.successMessage.set('');
    void this.router.navigate(['/staff/apply-course', row.course.courseId, 'apply'],
      { queryParams: { ...this.listQuery(), batch: row.batch?.batchId ?? null } });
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
        // 仅在服务端确认成功后显示确认信息，保留返回详情和查看申请的入口。
        // Show confirmation only after server success, retaining Back and My Applications navigation.
        next(result): void {
          page.blockedBatches.set(new Set([...page.blockedBatches(), batchId]));
          page.submittedBatchId.set(batchId);
          page.submitting.set(false);
          page.selected.set(null);
          page.justification = '';
          page.dissemination = '';
          // 提交成功后重新读取人数，不在前端猜测并发报名数。
          // Refresh occupancy after success instead of guessing concurrent submissions locally.
          page.successMessage.set('Application ' + result.applicationNumber + ' submitted successfully. Your training allowance has been reserved.');
          page.loadCourses();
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
      if (!(course.courseCode + " " + course.courseName).toLowerCase().includes(keyword)) continue;
      if (this.categoryId() && String(course.categoryId) !== this.categoryId()) continue;
      if (this.domainId() && String(course.domainId) !== this.domainId()) continue;
      result.push(course);
    }
    return result;
  }

  // 每门课程只生成一张卡片，详情再选择批次。
  // Produce one card per course and defer batch selection to its details.
  get courseRows(): CourseListRow[] {
    const result: CourseListRow[] = [];
    for (const course of this.filteredCourses) {
      result.push({ key: 'course-' + course.courseId, course, batch: this.batchesFor(course)[0] ?? null });
    }
    return result;
  }

  // 只展示开放批次；满员批次可查看，但不能申请。
  // Show open batches, retaining full batches for inspection but not application.
  batchesFor(course: CourseResponse) {
    return this.catalogue().batches.filter(function (batch) { return batch.courseId === course.courseId && batch.batchStatus === 'OPEN'; })
      .sort(function (a, b) { return a.startDate.localeCompare(b.startDate) || a.startTime.localeCompare(b.startTime); });
  }

  // 在申请页切换批次并保留已填文本，同时更新日期、天数及人数。
  // Switch batches on the form without clearing text, updating dates, days and occupancy.
  selectBatch(id: string): void {
    const row = this.details();
    if (!row || this.view() !== 'application' || this.submitting()) return;
    this.submitError.set('');
    const batch = this.batchesFor(row.course).find(function (item) { return item.batchId === Number(id); });
    if (!batch) return;
    void this.router.navigate([], { relativeTo: this.route,
      queryParams: { ...this.listQuery(), batch: batch.batchId }, replaceUrl: true });
  }

  // 价格属于课程，与开放批次数量无关，不再计算起价。
  // Price belongs to the course regardless of open batches; never calculate a starting price.
  price(course: CourseResponse): { amount: number } {
    return { amount: course.courseFee };
  }

  // 自定义图片加载失败时只切换一次本地默认图。
  // Fall back once to a local topic cover when a custom image fails.
  imageFailed(event: Event, course: CourseResponse): void {
    const image = event.target as HTMLImageElement;
    const fallback = defaultCourseCover(course);
    if (image.getAttribute('src') !== fallback) image.src = fallback;
  }

  // 缺失简介明确提示管理员尚未补充，不虚构课程大纲。
  // Clearly disclose missing descriptions instead of inventing a syllabus.
  description(course: CourseResponse): string { return course.description || 'Course introduction will be available soon. Explore the details to view available batches.'; }

  // 筛选和排序始终先于分页，避免同一课程跨页重复。
  // Filter and sort before pagination so a course never repeats across pages.
  get currentPage(): number { return Math.min(this.page(), Math.max(1, Math.ceil(this.courseRows.length / this.pageSize))); }

  // 当前页最多九张卡片，不使用卡片区域内部滚动条。
  // Render up to nine cards without an internal scrolling region.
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

  // 从已加载的目录读取机构，避免额外请求或跳转离开课程详情。
  // Read the provider from the loaded catalogue without another request or route change.
  findProvider(id: number): TrainingProviderResponse | undefined {
    return this.catalogue().providers.find(function (provider) { return provider.providerId === id; });
  }

  // 使用原生弹窗限制焦点范围，并保留课程及评价的当前状态。
  // Use a native modal to contain focus while preserving course and review state.
  openProvider(id: number): void {
    const provider = this.findProvider(id);
    const dialog = this.providerDialog?.nativeElement;
    if (!provider || !dialog) return;
    this.providerDetails.set(provider);
    if (!dialog.open) dialog.showModal();
  }

  // 关闭弹窗后恢复课程详情，浏览器会将焦点还给打开按钮。
  // Close the modal and let the browser restore focus to its trigger in course details.
  closeProvider(): void {
    this.providerDialog?.nativeElement.close();
    this.providerDetails.set(null);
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
    if (key === 'price') return this.price(row.course).amount;
    if (key === 'gems') return row.course.gemCount;
    if (key === 'domain') return this.domainName(row.course.domainId);
    if (key === 'category') return this.categoryName(row.course.categoryId);
    if (key === 'capacity') return row.batch ? [row.batch.enrolledCount, row.batch.batchSize] : null;
    return valueAt(row, key);
  }
}
