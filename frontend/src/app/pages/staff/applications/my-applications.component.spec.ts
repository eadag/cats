import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { HttpErrorResponse } from '@angular/common/http';
import { Subject } from 'rxjs';
import { of, throwError } from 'rxjs';
import { MyApplicationsComponent } from './my-applications.component';
import { CourseApplicationService } from '../../../services/course-application.service';
import { PaginationComponent } from '../../../components/pagination/pagination.component';
import type { PersonalApplication } from '../../../models/personal-application.model';

// 构造仅用于测试的记录，验证数据超过一页时的真实分页行为。
// Create test-only records to verify pagination when the dataset exceeds one page.
function fixtures(): PersonalApplication[] {
  const rows: PersonalApplication[] = [];
  for (let id = 1; id <= 17; id++) {
    rows.push({ courseId: 1, courseCode: 'CRS-' + String(1).padStart(6, '0'), applicationNumber: 'APP-' + String(id).padStart(6, '0'), applicationId: id, courseName: 'Course ' + id, domainName: 'TECHNOLOGY', categoryName: 'INTERNAL', providerName: 'Test Provider',
      startDate: '2026-01-05', startTime: '09:00:00', trainingDays: 0.5, batchSize: 20, enrolledCount: 3, courseFee: 100, status: id <= 7 ? 'APPROVED' : id <= 14 ? 'COMPLETED' : id === 15 ? 'REJECTED' : id === 16 ? 'CANCELLED' : 'DELETED',
      justification: 'Learn', dissemination: null, reviewComment: null, experienceComments: null,
      version: 0, canEdit: id <= 2, canWithdraw: id <= 7, canComplete: false, submittedAt: '2026-01-01T10:00:00', completedAt: id > 7 && id <= 14 ? '2026-01-06T10:00:00' : null });
  }
  rows[0].status = 'APPLIED'; rows[1].status = 'UPDATED';
  return rows;
}
class RecordsStub {
  fail = false;
  response = new Subject<unknown>();
  updates: unknown[][] = [];
  withdrawals: unknown[][] = [];
  completions: unknown[][] = [];
  // 捕获完成参数并延迟响应，验证反馈与归档只在成功后生效。
  // Capture completion arguments and delay the response to verify feedback and archiving only on success.
  completeApplication(id: number, feedback: string, rating: number, version: number) { this.completions.push([id, feedback, rating, version]); return this.response; }
  // 记录请求参数并延迟返回，验证提交期间的重复操作保护。
  // Record parameters and delay responses to verify duplicate-submission protection.
  updateApplication(id: number, justification: string, dissemination: string | null, version: number) {
    this.updates.push([id, justification, dissemination, version]); return this.response;
  }
  // 记录是否为已批准申请，以验证对应撤回路径选择。
  // Record whether the application is approved to verify withdrawal routing.
  withdrawApplication(id: number, version: number, approved: boolean) {
    this.withdrawals.push([id, version, approved]); return this.response;
  }

  // 模拟加载成功或失败，不改变真实数据库。
  // Simulate success or failure without changing the real database.
  getMyRecords() {
    if (this.fail) return throwError(function () { return new Error('Offline'); });
    return of({ records: fixtures() });
  }
}

describe('My Applications pagination', function () {
  let service: RecordsStub;
  // 隔离测试服务并提供路由上下文。
  // Isolate the test service and provide a router context.
  beforeEach(function () {
    service = new RecordsStub();
    TestBed.configureTestingModule({ imports: [MyApplicationsComponent], providers: [provideRouter([]), { provide: CourseApplicationService, useValue: service }] });
  });

  // 已完成、取消和拒绝明确分区，不根据日期猜测已完成状态。
  // Separate completed, cancelled and rejected records without inferring completion from dates.
  it('puts only completed courses in history', function () {
    const page = TestBed.createComponent(MyApplicationsComponent).componentInstance;
    expect(page.filtered('applications').length).toBe(10);
    expect(page.filtered('history').length).toBe(7);
    for (const record of page.filtered('history')) expect(record.status).toBe('COMPLETED');
    expect(page.visible('applications').length).toBe(5);
    expect(page.visible('history').length).toBe(5);
  });

  // 申请和历史列表均展示人数上限，详情沿用同一接口值。
  // Both lists show capacity, and the details dialog uses the same API value.
  it('shows batch size in applications, history and application details', async function () {
    const fixture = TestBed.createComponent(MyApplicationsComponent);
    fixture.detectChanges(); await fixture.whenStable();
    const element: HTMLElement = fixture.nativeElement;
    for (const table of element.querySelectorAll('table')) {
      expect(table.querySelectorAll('th')[7].textContent).toBe('Batch Size');
      expect(table.querySelectorAll('tbody tr')[0].querySelectorAll('td')[7].textContent?.trim()).toBe('3 / 20');
    }
    const dialog = element.querySelector('dialog')!;
    dialog.showModal = function () { dialog.setAttribute('open', ''); };
    element.querySelector<HTMLButtonElement>('button[aria-label^="View Course"]')!.click();
    fixture.detectChanges();
    expect(dialog.textContent).toContain('3 / 20 (enrolled / maximum)');
  });

  // 独立申请页面只有一张表和一个搜索框，分页后仍不混入已完成记录。
  // The applications page has one table and search field, excluding completed records on every page.
  it('paginates a single applications list and resets search to page one', async function () {
    const fixture = TestBed.createComponent(MyApplicationsComponent);
    fixture.detectChanges(); await fixture.whenStable();
    const element: HTMLElement = fixture.nativeElement;
    expect(element.querySelectorAll('table').length).toBe(1);
    expect(element.querySelectorAll('input[type="search"]').length).toBe(1);
    expect(element.querySelector('#application-status')).not.toBeNull();
    element.querySelector<HTMLButtonElement>('nav[aria-label="My Applications pagination"] [aria-label="Next page"]')!.click(); fixture.detectChanges();
    expect(fixture.componentInstance.pages.applications()).toBe(2);
    expect(element.querySelectorAll('tbody tr').length).toBe(5);
    const input = element.querySelector<HTMLInputElement>('input[type="search"]')!;
    input.value = 'APP-000001'; input.dispatchEvent(new Event('input')); fixture.detectChanges();
    expect(fixture.componentInstance.currentPage('applications')).toBe(1);
    expect(element.querySelectorAll('tbody tr').length).toBe(1);
    expect(element.querySelector('tbody')!.textContent).toContain('APP-000001');
    input.value = 'No match'; input.dispatchEvent(new Event('input')); fixture.detectChanges();
    expect(element.querySelectorAll('tbody tr').length).toBe(0);
    expect(element.querySelector('.empty')!.textContent).toContain('No matching');
  });

  // 历史路由只显示已完成课程，最后一页、排序和只读详情均可使用。
  // The history route shows only completed courses with paging, sorting and read-only details.
  it('renders a standalone history list without application actions', async function () {
    TestBed.overrideProvider(ActivatedRoute, { useValue: { snapshot: { data: { applicationSection: 'history' } } } });
    const fixture = TestBed.createComponent(MyApplicationsComponent);
    fixture.detectChanges(); await fixture.whenStable();
    const element: HTMLElement = fixture.nativeElement;
    expect(element.querySelector('h1')!.textContent).toContain('Course History');
    expect(element.querySelector('#application-status')).toBeNull();
    expect(element.querySelectorAll('table').length).toBe(1);
    expect(element.querySelectorAll('tbody tr').length).toBe(5);
    expect(element.querySelector('thead')!.textContent).not.toContain('Actions');
    expect(element.querySelector('.actions')).toBeNull();
    element.querySelector<HTMLButtonElement>('nav [aria-label="Next page"]')!.click(); fixture.detectChanges();
    expect(element.querySelectorAll('tbody tr').length).toBe(2);
    expect(element.querySelector('nav')!.textContent).toContain('6–7 of 7');
    element.querySelector<HTMLButtonElement>('th[sortKey="courseName"] button')!.click(); fixture.detectChanges();
    expect(fixture.componentInstance.currentPage('history')).toBe(1);
    const dialog = element.querySelector('dialog')!;
    dialog.showModal = function () { dialog.setAttribute('open', ''); };
    element.querySelector<HTMLButtonElement>('tbody .course-details-link')!.click(); fixture.detectChanges();
    expect(fixture.componentInstance.selected()!.status).toBe('COMPLETED');
    expect(fixture.componentInstance.mode()).toBe('view');
    expect(dialog.querySelector('form')).toBeNull();
    expect(service.updates).toEqual([]); expect(service.withdrawals).toEqual([]);
  });

  // 浏览器直接进入和来回导航都会选择正确列表，不残留上个页面标题或记录。
  // Direct entry and navigation in both directions select the right list without stale titles or records.
  it('switches between applications and history routes', async function () {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers: [provideRouter([
      { path: 'applications', component: MyApplicationsComponent },
      { path: 'course-history', component: MyApplicationsComponent, data: { applicationSection: 'history' } }
    ]), { provide: CourseApplicationService, useValue: service }] });
    const harness = await RouterTestingHarness.create();
    for (const path of ['/course-history', '/applications', '/course-history']) {
      await harness.navigateByUrl(path, MyApplicationsComponent);
      expect(harness.routeNativeElement!.querySelector('h1')!.textContent).toContain(path === '/applications' ? 'My Applications' : 'Course History');
      expect(harness.routeNativeElement!.querySelectorAll('table').length).toBe(1);
      expect(!!harness.routeNativeElement!.querySelector('.history-table')).toBe(path === '/course-history');
    }
  });

  // 请求失败与空列表有不同展示，并支持重新加载。
  // Distinguish request failures from empty lists and support reloading.
  it('shows a retryable error without fake empty results', async function () {
    service.fail = true;
    const fixture = TestBed.createComponent(MyApplicationsComponent);
    fixture.detectChanges(); await fixture.whenStable();
    expect(fixture.nativeElement.querySelector('[role="alert"]')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('.empty')).toBeNull();
    service.fail = false; fixture.componentInstance.load(); fixture.detectChanges();
    expect(fixture.componentInstance.records().length).toBe(17);
    expect(fixture.nativeElement.querySelector('[role="alert"]')).toBeNull();
  });

  // 大量页面只显示首尾和邻近编号，空页不触发非法翻页。
  // Show bounded page-number controls for large datasets and reject invalid navigation for empty lists.
  it('keeps pagination controls bounded and handles zero rows', function () {
    const pager = new PaginationComponent();
    pager.totalItems = 1000; pager.pageSize = 5; pager.page = 100;
    expect(pager.numbers).toEqual([1, 0, 99, 100, 101, 0, 200]);
    expect(pager.first).toBe(496); expect(pager.last).toBe(500);
    pager.totalItems = 0;
    expect(pager.current).toBe(1); expect(pager.first).toBe(0); expect(pager.last).toBe(0);
  });
  // 编辑仅适用于待审批；已批准记录即使错误带有可编辑标记也不能保存。
  // Editing is pending-only, even if an approved record incorrectly carries an editable flag.
  it('limits editing to pending applications and keeps withdrawal available for approved ones', function () {
    const page = TestBed.createComponent(MyApplicationsComponent).componentInstance;
    const approved = { ...fixtures()[2], canEdit: true };
    page.selected.set(approved); page.justification = 'Changed'; page.save();
    expect(service.updates.length).toBe(0);
    expect(page.canWithdraw(approved)).toBe(true);
    page.confirmWithdrawal(); page.confirmWithdrawal();
    expect(service.withdrawals).toEqual([[approved.applicationId, 0, true]]);
    expect(page.busy()).toBe(true);
    service.response.next({}); service.response.complete();
    expect(page.selected()).toBeNull();
    expect(page.success()).toContain('Application cancelled.');
    expect(page.success()).toContain('returned');
  });

  // 编辑携带旧页面版本且不能重复提交；可选交接内容可清空。
  // Send the displayed version once and allow optional work coverage to be cleared.
  it('submits a trimmed pending edit once with its expected version', function () {
    const page = TestBed.createComponent(MyApplicationsComponent).componentInstance;
    const item = { ...fixtures()[0], version: 4 };
    page.selected.set(item); page.justification = '  Updated reason  '; page.dissemination = '   ';
    page.save(); page.save();
    expect(service.updates).toEqual([[item.applicationId, 'Updated reason', null, 4]]);
    service.response.next({}); service.response.complete();
    expect(page.busy()).toBe(false);
    expect(page.success()).toContain('awaiting review');
  });

  // 版本冲突保留用户输入，并禁止在旧版本上继续写入。
  // Preserve user input after a version conflict and prevent further writes against the stale version.
  it('requires reloading after a version conflict', function () {
    const page = TestBed.createComponent(MyApplicationsComponent).componentInstance;
    page.selected.set(fixtures()[0]); page.justification = 'My edited reason'; page.save();
    service.response.error(new HttpErrorResponse({ status: 409 }));
    expect(page.conflict()).toBe(true); expect(page.justification).toBe('My edited reason');
    page.save(); page.confirmWithdrawal();
    expect(service.updates.length).toBe(1); expect(service.withdrawals.length).toBe(0);
  });

  // 校验批准前后的按钮和确认文案，避免取消仍被显示为撤回。
  // Verify action and confirmation labels before and after approval so cancellation is not shown as withdrawal.
  it('shows Cancel for approved applications and Withdraw for pending confirmation', async function () {
    const fixture = TestBed.createComponent(MyApplicationsComponent);
    fixture.detectChanges(); await fixture.whenStable();
    const page = fixture.componentInstance;
    const element: HTMLElement = fixture.nativeElement;
    const dialog = element.querySelector('dialog')!;
    dialog.showModal = function () { dialog.setAttribute('open', ''); };
    dialog.close = function () { dialog.removeAttribute('open'); };
    page.records.set([fixtures()[2]]); fixture.detectChanges();
    const button = element.querySelector<HTMLButtonElement>('.actions button')!;
    expect(button.textContent?.trim()).toBe('Cancel');
    expect(button.getAttribute('aria-label')).toBe('Cancel Course 3');
    button.click(); fixture.detectChanges();
    expect(dialog.querySelector('.dialog-heading')!.textContent).toContain('Cancel application');
    expect(dialog.querySelector('.withdraw-note')!.textContent).toContain('Cancel this application?');
    expect(dialog.querySelector('footer .danger')!.textContent?.trim()).toBe('Confirm cancellation');
    page.busy.set(true); fixture.detectChanges();
    expect(dialog.querySelector('footer .danger')!.textContent?.trim()).toBe('Cancelling…');
    page.busy.set(false); page.selected.set(fixtures()[0]); page.mode.set('withdraw'); fixture.detectChanges();
    expect(dialog.querySelector('.dialog-heading')!.textContent).toContain('Withdraw application');
    expect(dialog.querySelector('.withdraw-note')!.textContent).toContain('Withdraw this application?');
    expect(dialog.querySelector('footer .danger')!.textContent?.trim()).toBe('Confirm withdrawal');
    page.confirmWithdrawal(); fixture.detectChanges();
    expect(dialog.querySelector('footer .danger')!.textContent?.trim()).toBe('Withdrawing…');
    expect(service.withdrawals).toEqual([[1, 0, false]]);
    service.response.next({});
    expect(page.success()).toContain('Application withdrawn.');
  });

  // 待审批撤回使用撤回路径，编辑窗口只有确认撤回后才发送请求。
  // Use the pending withdrawal path and send a request only after confirmation.
  it('waits for confirmation before withdrawing a pending application', function () {
    const page = TestBed.createComponent(MyApplicationsComponent).componentInstance;
    page.selected.set(fixtures()[0]); page.requestWithdrawal();
    expect(service.withdrawals.length).toBe(0); expect(page.mode()).toBe('withdraw');
    page.confirmWithdrawal(); expect(service.withdrawals).toEqual([[1, 0, false]]);
  });

  // Complete 只针对后端允许的已批准记录；空白反馈不能提交或移动记录。
  // Complete applies only to server-eligible approved records; blank feedback cannot submit or move records.
  it('requires an ended approved course and nonblank feedback before completion', function () {
    const page = TestBed.createComponent(MyApplicationsComponent).componentInstance;
    expect(page.canComplete({ ...fixtures()[0], canComplete: true })).toBe(false);
    expect(page.canComplete(fixtures()[2])).toBe(false);
    const item = { ...fixtures()[2], canComplete: true, canWithdraw: false };
    page.records.set([item]); page.openCompletion(item); page.feedback = '   '; page.complete();
    expect(service.completions.length).toBe(0); expect(page.actionError()).toContain('feedback');
    expect(page.filtered('history').length).toBe(0);
    page.feedback = 'x'.repeat(256); page.complete(); expect(service.completions.length).toBe(0);
    page.feedback = 'Useful';
    for (const rating of [null, 0, 6, 3.5]) {
      page.satisfactionRating = rating; page.complete();
      expect(page.actionError()).toContain('rating'); expect(service.completions.length).toBe(0);
    }
  });

  // 提交携带显示版本，只成功一次后才更新状态、反馈和历史列表。
  // Submit the displayed version and update state, feedback and history only after one confirmed success.
  it('moves a course to history only after the server accepts its feedback', function () {
    const page = TestBed.createComponent(MyApplicationsComponent).componentInstance;
    const item = { ...fixtures()[2], version: 5, canComplete: true, canWithdraw: false };
    page.records.set([item]); page.openCompletion(item); page.feedback = '  I can apply these skills at work.  '; page.satisfactionRating = 4;
    page.complete(); page.complete();
    expect(service.completions).toEqual([[item.applicationId, 'I can apply these skills at work.', 4, 5]]);
    expect(page.filtered('applications').length).toBe(1); expect(page.filtered('history').length).toBe(0);
    service.response.next({ applicationNumber: 'APP-' + String(item.applicationId).padStart(6, '0'), applicationId: item.applicationId, applicationStatus: 'COMPLETED', experienceComments: 'I can apply these skills at work.', satisfactionRating: 4, completedAt: '2026-10-06T10:00:00', version: 6 });
    expect(page.filtered('applications').length).toBe(0); expect(page.filtered('history').length).toBe(1);
    expect(page.filtered('history')[0].experienceComments).toBe('I can apply these skills at work.');
    expect(page.canComplete(page.filtered('history')[0])).toBe(false); expect(page.selected()).toBeNull();
  });

  // 失败保留反馈和原列表；冲突不能在旧版本上重复提交。
  // Preserve feedback and the original list on failure; conflicts cannot be resubmitted against a stale version.
  it('preserves feedback and does not archive a failed completion', function () {
    const page = TestBed.createComponent(MyApplicationsComponent).componentInstance;
    const item = { ...fixtures()[2], canComplete: true, canWithdraw: false };
    page.records.set([item]); page.openCompletion(item); page.feedback = 'Useful course'; page.satisfactionRating = 4; page.complete();
    service.response.error(new HttpErrorResponse({ status: 409 }));
    expect(page.feedback).toBe('Useful course'); expect(page.filtered('history').length).toBe(0);
    expect(page.conflict()).toBe(true); page.complete(); expect(service.completions.length).toBe(1);
  });

  // 列表显示 Complete，反馈为空时按钮禁用，历史中仍没有操作列。
  // Render Complete, disable submission for empty feedback and retain history without actions.
  it('renders the Complete button and required feedback form in English', async function () {
    const fixture = TestBed.createComponent(MyApplicationsComponent); fixture.detectChanges(); await fixture.whenStable();
    const page = fixture.componentInstance;
    page.records.set([{ ...fixtures()[2], canComplete: true, canWithdraw: false }]); fixture.detectChanges();
    const dialog: HTMLDialogElement = fixture.nativeElement.querySelector('dialog');
    // 测试 DOM 缺少原生弹窗方法，只在此测试中模拟。
    // Simulate native dialog methods missing from the test DOM only in this test.
    dialog.showModal = function () { dialog.setAttribute('open', ''); };
    dialog.close = function () { dialog.removeAttribute('open'); };
    fixture.nativeElement.querySelector('button[aria-label="Complete Course 3"]').click(); fixture.detectChanges(); await fixture.whenStable();
    expect(fixture.nativeElement.querySelector('#completion-feedback').required).toBe(true);
    const options: HTMLInputElement[] = Array.from(fixture.nativeElement.querySelectorAll('input[name="satisfactionRating"]'));
    expect(options.length).toBe(5);
    // 提交前可以反复提高或降低评分，始终只点亮最左侧选定数量的星星。
    // Repeatedly raise or lower the rating before submitting, lighting only the leftmost selected stars.
    for (const score of [3, 5, 1, 4, 3]) {
      options[score - 1].click(); fixture.detectChanges(); await fixture.whenStable();
      expect(page.satisfactionRating).toBe(score);
      const labels: NodeListOf<HTMLLabelElement> = fixture.nativeElement.querySelectorAll('.rating-options label');
      labels.forEach(function (label, index) { expect(label.classList.contains('lit')).toBe(index < score); });
      expect(options[score - 1].checked).toBe(true);
      expect(fixture.nativeElement.querySelector('.satisfaction-picker').textContent).not.toMatch(/\d\s*\/\s*5/);
    }
    expect(service.completions.length).toBe(0);

    const submitButton: HTMLButtonElement = fixture.nativeElement.querySelector('button[form="application-complete"]');
    expect(submitButton.disabled).toBe(false);
    submitButton.click(); fixture.detectChanges();
    expect(service.completions.length).toBe(0);
    expect(fixture.nativeElement.querySelector('.validation-message')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('table.history-table')).toBeNull();
  });

  // 两块列表排序独立，切换上方表头只重置上方页码并排序所有筛选结果。
  // Sort both lists independently, resetting only the upper page and sorting every filtered record.
  it('sorts active and history tables independently across pages and preserves filtering', function () {
    const fixture = TestBed.createComponent(MyApplicationsComponent); fixture.detectChanges();
    const page = fixture.componentInstance;
    page.pages.applications.set(2); page.pages.history.set(2); fixture.detectChanges();
    const header: HTMLTableCellElement = fixture.nativeElement.querySelectorAll('table')[0].querySelector('th[sortKey="courseName"]');
    header.querySelector('button')!.click(); fixture.detectChanges();
    expect(page.pages.applications()).toBe(1); expect(page.pages.history()).toBe(2);
    expect(page.visible('applications').map(function (r) { return r.courseName; })).toEqual(['Course 1', 'Course 2', 'Course 3', 'Course 4', 'Course 5']);
    expect(page.sorts.history.key()).toBe('completedAt');
    page.search.applications.set('Course 1'); page.resetPage('applications');
    expect(page.visible('applications').map(function (r) { return r.courseName; })).toEqual(['Course 1', 'Course 15', 'Course 16', 'Course 17']);
    header.querySelector('button')!.click(); fixture.detectChanges();
    expect(page.visible('applications')[0].courseName).toBe('Course 17');
  });

  // 申请名称仍可打开只读详情，待审批记录仍保留编辑入口。
  // Application names still open read-only details and pending records retain editing controls.
  it('preserves details and editing on the applications page', function () {
    const fixture = TestBed.createComponent(MyApplicationsComponent); fixture.detectChanges();
    const page = fixture.componentInstance;
    const element: HTMLElement = fixture.nativeElement;
    const dialog = element.querySelector('dialog')!;
    dialog.showModal = function () { dialog.setAttribute('open', ''); };
    dialog.close = function () { dialog.removeAttribute('open'); };
    element.querySelector<HTMLButtonElement>('tbody .course-details-link')!.click(); fixture.detectChanges();
    expect(page.mode()).toBe('view'); expect(dialog.hasAttribute('open')).toBe(true);
    page.closeDetails(); page.search.applications.set('APP-000001'); page.resetPage('applications'); fixture.detectChanges();
    expect(element.querySelector('button[aria-label^="Edit "]')).not.toBeNull();
    expect(service.updates).toEqual([]); expect(service.withdrawals).toEqual([]);
  });
  // 每种状态筛选与搜索同时生效，改变筛选返回第一页且不混入课程历史。
  // Combine every status filter with search, reset paging and keep completed history separate.
  it('filters My Statuses including updated submissions and withdrawn records', async function () {
    const fixture = TestBed.createComponent(MyApplicationsComponent); fixture.detectChanges(); await fixture.whenStable();
    const page = fixture.componentInstance;
    const select: HTMLSelectElement = fixture.nativeElement.querySelector('#application-status');
    expect(Array.from(select.options).map(function (option) { return option.textContent?.trim(); })).toEqual(['All Statuses', 'Pending', 'Approved', 'Rejected', 'Cancelled', 'Withdrawn']);
    for (const [status, expected] of [['PENDING', 2], ['APPROVED', 5], ['REJECTED', 1], ['CANCELLED', 1], ['DELETED', 1], ['', 10]] as const) {
      page.pages.applications.set(2); select.value = status; select.dispatchEvent(new Event('change')); fixture.detectChanges();
      expect(page.filtered('applications').length).toBe(expected);
      expect(page.currentPage('applications')).toBe(1);
      expect(page.filtered('history').length).toBe(7);
    }
    select.value = 'PENDING'; select.dispatchEvent(new Event('change')); fixture.detectChanges();
    expect(page.filtered('applications').map(function (row) { return row.status; })).toEqual(['UPDATED', 'APPLIED']);
    page.search.applications.set('APP-000001'); fixture.detectChanges();
    expect(page.filtered('applications').length).toBe(1);
    page.search.applications.set('No match'); fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.empty').textContent).toContain('No matching courses');
  });

});
