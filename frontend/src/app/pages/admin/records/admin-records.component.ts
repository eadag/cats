import { ValidateFormDirective, ValidationFieldDirective } from '../../../directives/validate-form.directive';
import { AdminDialogComponent } from '../shared/admin-dialog.component';
import { IconComponent } from '../../../components/icon/icon.component';
import { ListSort, SortValue, valueAt } from '../../../components/sorting/list-sort';
import { SortHeaderComponent } from '../../../components/sorting/sort-header.component';
import { SortControlComponent } from '../../../components/sorting/sort-control.component';
import { ADMIN_LIST_PAGE_SIZE } from '../../../components/pagination/pagination.config';
import { EnglishDateInputComponent } from '../../../components/date-input/english-date-input.component';
import { Component, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { PaginationComponent } from '../../../components/pagination/pagination.component';
import { AdminManagementService } from '../../../services/admin-management.service';
import { ClaimApprovalService } from '../../../services/claim-approval.service';
import type { AdminApplication, AdminTrainingData } from '../../../models/admin-management.model';
import type { CourseFeeClaim, ClaimAttachment } from '../../../models/course-fee-claim.model';
import { adminError, displayName, endDate, csvCell, downloadFile } from '../shared/admin-format';

export interface AdminRecordRow {
  key: number;
  courseId: number;
  courseCode: string;
  application: AdminApplication;
  claim: CourseFeeClaim | null;
  employeeName: string;
  courseName: string;
  category: string;
  start: string;
  end: string;
  days: number;
  fee: number;
  batchSize: number;
  enrolledCount: number;
  status: string;
  reviewer: string;
}
@Component({
  selector: 'app-admin-records',
  standalone: true,
  imports: [ValidateFormDirective, ValidationFieldDirective, AdminDialogComponent, IconComponent, SortHeaderComponent, SortControlComponent, EnglishDateInputComponent, CommonModule, FormsModule, PaginationComponent],
  templateUrl: './admin-records.component.html',
  styleUrl: '../shared/admin-page.scss',
})
export class AdminRecordsComponent implements OnInit {
  readonly listSort = new ListSort('submittedAt', 'descending');
  readonly documentSort = new ListSort('uploadedAt');

  readonly claimsMode: boolean;
  readonly display = displayName;
  readonly year = new Date().getFullYear();
  data = signal<AdminTrainingData | null>(null);
  rows = signal<AdminRecordRow[]>([]);
  loading = signal(false);
  busy = signal(false);
  error = signal('');
  notice = signal('');
  selected = signal<AdminRecordRow | null>(null);
  evidence = signal<ClaimAttachment[]>([]);
  detailLoading = signal(false);
  freshClaim = signal<CourseFeeClaim | null>(null);
  paying = signal(false);
  paymentTime = '';
  documentPage = 1;
  search = '';
  employeeId = '';
  managerId = '';
  status = '';
  category = '';
  from = '';
  to = '';
  page = 1;
  readonly pageSize = ADMIN_LIST_PAGE_SIZE;
  claimTab = 'APPROVED';
  // 两类记录页共享只读展示，付款操作只在报销页提供。
  // Share read-only record display; payment registration exists only on the claims page.
  constructor(
    private readonly api: AdminManagementService,
    private readonly claimApi: ClaimApprovalService,
    route: ActivatedRoute,
  ) {
    this.claimsMode = route.snapshot.data['recordsKind'] === 'claims';
  }
  // 加载全公司已授权记录。
  // Load authorized organisation-wide records.
  ngOnInit(): void {
    void this.load();
  }
  // 按真实外键组合员工、课程与批次，关联缺失时报错而不隐藏记录。
  // Join actual employee, course and batch foreign keys; report missing links rather than hiding records.
  async load(): Promise<void> {
    this.loading.set(true);
    this.error.set('');
    try {
      const data = await firstValueFrom(this.api.training(this.claimsMode));
      const result: AdminRecordRow[] = [];
      if (this.claimsMode) {
        for (const claim of data.claims) {
          const application = data.applications.find(function (item) {
            return item.applicationId === claim.applicationId;
          });
          if (!application) throw new Error('Missing claim application');
          result.push(this.join(data, application, claim));
        }
      } else
        for (const application of data.applications)
          result.push(this.join(data, application, null));
      result.sort(function (a, b) {
        return (
          (b.claim?.submittedAt ?? b.application.submittedAt).localeCompare(
            a.claim?.submittedAt ?? a.application.submittedAt,
          ) || b.key - a.key
        );
      });
      this.data.set(data);
      this.rows.set(result);
      this.page = Math.max(1, Math.min(this.page, Math.ceil(this.filtered.length / this.pageSize)));
    } catch (error) {
      this.error.set(adminError(error));
    } finally {
      this.loading.set(false);
    }
  }
  // 列表中的审核人来自已保存审核记录，不假设当前经理就是历史审核人。
  // Resolve reviewers from saved review records rather than assuming the current manager reviewed the request.
  join(
    data: AdminTrainingData,
    app: AdminApplication,
    claim: CourseFeeClaim | null,
  ): AdminRecordRow {
    const batch = data.catalogue.batches.find(function (item) {
      return item.batchId === app.batchId;
    });
    if (!batch) throw new Error('Missing batch');
    const course = data.catalogue.courses.find(function (item) {
      return item.courseId === batch.courseId;
    });
    const employee = data.employees.find(function (item) {
      return item.employeeId === app.employeeId;
    });
    if (!course || !employee) throw new Error('Missing course or employee');
    const category = data.catalogue.categories.find(function (item) {
      return item.categoryId === course.categoryId;
    });
    const reviewerId = claim ? claim.reviewedBy : app.reviewedBy;
    const reviewer = data.employees.find(function (item) {
      return item.employeeId === reviewerId;
    });
    return {
      key: claim?.claimId ?? app.applicationId,
      courseId: course.courseId,
      courseCode: course.courseCode,
      application: app,
      claim,
      employeeName: employee.fullName,
      courseName: course.courseName,
      category: category?.categoryName ?? '',
      start: batch.startDate,
      end: endDate(batch.startDate, batch.duration),
      days: batch.trainingDays,
      fee: batch.courseFee,
      batchSize: batch.batchSize,
      enrolledCount: batch.enrolledCount,
      status: claim?.status ?? app.applicationStatus,
      reviewer: reviewer?.fullName ?? 'Not reviewed',
    };
  }
  // 经理筛选对应目前的直属团队。
  // Manager filtering refers to the current direct team.
  get managers() {
    const result = [];
    for (const employee of this.data()?.employees ?? [])
      for (const role of employee.roles)
        if (role.roleName.toUpperCase() === 'MANAGER') {
          result.push(employee);
          break;
        }
    return result;
  }
  // 当前日期区间必须按先后顺序填写。
  // Require a chronological filter range.
  get invalidRange(): boolean {
    return !!this.from && !!this.to && this.from > this.to;
  }
  // 申请按培训日期区间重叠筛选，报销按提交日期筛选。
  // Filter applications by overlapping training dates and claims by submission date.
  get filtered(): AdminRecordRow[] {
    if (this.invalidRange) return [];
    const result: AdminRecordRow[] = [];
    const query = this.search.trim().toLowerCase();
    for (const row of this.rows()) {
      if (this.claimsMode && this.claimTab && row.status !== this.claimTab) continue;
      if (this.status && row.status !== this.status) continue;
      if (query && !(row.courseCode + ' ' + row.application.applicationNumber + ' ' + (row.claim?.claimNumber ?? '') + ' ' + row.employeeName + ' ' + row.courseName).toLowerCase().includes(query))
        continue;
      if (this.employeeId && String(row.application.employeeId) !== this.employeeId) continue;
      if (this.category && row.category !== this.category) continue;
      const employee = this.data()?.employees.find(function (item) {
        return item.employeeId === row.application.employeeId;
      });
      if (this.managerId && String(employee?.reportingManagerId) !== this.managerId) continue;
      const start = row.claim ? row.claim.submittedAt.slice(0, 10) : row.start;
      const end = row.claim ? start : row.end;
      if ((this.from && end < this.from) || (this.to && start > this.to)) continue;
      result.push(row);
    }
    return result;
  }
  // 页码控制可见行数。
  // Use page numbers to bound the visible rows.
  get visible(): AdminRecordRow[] {
    return this.listSort.apply(this.filtered, this.sortValue.bind(this)).slice((this.page - 1) * this.pageSize, this.page * this.pageSize);
  }
  // 修改筛选或页大小时返回第一页。
  // Return to page one after filter or page-size changes.
  resetPage(): void {
    this.page = 1;
  }
  // 报销分组计数使用完整记录，不依赖当前页。
  // Count claim groups from all records, independently of the current page.
  count(status: string): number {
    let count = 0;
    for (const row of this.rows()) if (!status || row.status === status) count++;
    return count;
  }
  // 切换报销分组清空状态筛选，避免冲突条件。
  // Clear the status filter when switching claim groups to avoid contradictory filters.
  tab(status: string): void {
    this.claimTab = status;
    this.status = '';
    this.page = 1;
  }
  // 打开报销详情时重读状态和附件，以免依据过期列表登记付款。
  // Re-read claim status and evidence on opening so payment is not based on a stale list.
  async open(row: AdminRecordRow, payment = false): Promise<void> {
    if (this.busy() || this.detailLoading()) return;
    this.selected.set(row);
    this.error.set('');
    this.notice.set('');
    this.evidence.set([]);
    this.freshClaim.set(null);
    this.paying.set(false);
    this.documentPage = 1;
    if (!row.claim) return;
    this.detailLoading.set(true);
    try {
      const result = await firstValueFrom(this.claimApi.getEvidence(row.claim.claimId));
      this.evidence.set(result.attachments);
      this.freshClaim.set(result.claim);
      this.paying.set(payment && result.claim.status === 'APPROVED');
      this.paymentTime = this.singaporeNow();
    } catch (error) {
      this.error.set(adminError(error));
    } finally {
      this.detailLoading.set(false);
    }
  }
  // 生成新加坡本地日期时间供付款记录填写。
  // Generate a Singapore local timestamp for payment registration.
  singaporeNow(): string {
    const parts = new Intl.DateTimeFormat('sv-SE', {
      timeZone: 'Asia/Singapore',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    }).format(new Date());
    return parts.replace(' ', 'T');
  }
  // 确认已实际支付后才登记，不触发银行转账；后端再次检查状态及重复付款。
  // Record an actual payment only after confirmation; no bank transfer occurs and the backend rechecks state and duplicates.
  async reimburse(): Promise<void> {
    const claim = this.freshClaim();
    if (!claim || claim.status !== 'APPROVED' || !this.paymentTime || this.busy()) return;
    this.busy.set(true);
    this.error.set('');
    try {
      await firstValueFrom(
        this.api.action('/course-fee-claims/' + claim.claimId + '/reimburse', {
          paymentTime: this.paymentTime.length === 16 ? this.paymentTime + ':00' : this.paymentTime,
        }),
      );
      this.selected.set(null);
      this.paying.set(false);
      this.notice.set('Reimbursement recorded.');
      await this.load();
    } catch (error) {
      this.error.set(adminError(error));
    } finally {
      this.busy.set(false);
    }
  }
  // 下载权限保护的附件，不暴露文件存储路径。
  // Download authorized evidence without exposing storage paths.
  async download(item: ClaimAttachment): Promise<void> {
    try {
      const blob = await firstValueFrom(this.claimApi.download(item.attachmentId));
      downloadFile(blob, item.fileName);
    } catch (error) {
      this.error.set(adminError(error));
    }
  }
  // 附件列表也按页展示。
  // Paginate the attachment list as well.
  get documents(): ClaimAttachment[] {
    return this.documentSort.apply(this.evidence()).slice((this.documentPage - 1) * this.pageSize, this.documentPage * this.pageSize);
  }
  // 导出当前筛选的全部页，仅在本地生成 CSV。
  // Export all pages of the current filter as a local CSV file.
  export(): void {
    const lines = [
      [
        'Course ID',
        this.claimsMode ? 'Claim ID' : 'Application ID',
        'Employee',
        'Course',
        'From',
        'To',
        'Training days',
        this.claimsMode ? 'Claim amount (SGD)' : 'Course fee (SGD)',
        'Status',
        'Reviewer',
      ]
        .map(csvCell)
        .join(','),
    ];
    for (const row of this.filtered)
      lines.push(
        [
          row.courseCode,
          row.claim?.claimNumber ?? row.application.applicationNumber,
          row.employeeName,
          row.courseName,
          row.start,
          row.end,
          row.days,
          row.claim?.claimAmount ?? row.fee,
          displayName(row.status),
          row.reviewer,
        ]
          .map(csvCell)
          .join(','),
      );
    downloadFile(
      new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' }),
      this.claimsMode ? 'claims.csv' : 'applications.csv',
    );
  }

  // 按显示名称或真实数值排序，不按关联 ID 或格式化货币文本排序。
  // Sort displayed names or numeric values, not foreign IDs or formatted currency text.
  sortValue(row: AdminRecordRow, key: string): SortValue {
    if (key === 'submittedAt') return row.claim?.submittedAt ?? row.application.submittedAt;
    if (key === 'capacity') return [row.enrolledCount, row.batchSize];
    if (key === 'status') return this.display(row.status);
    return valueAt(row, key);
  }
}
