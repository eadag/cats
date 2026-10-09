import { IconComponent } from '../../../components/icon/icon.component';
import { Component, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { AdminManagementService } from '../../../services/admin-management.service';
import type { AdminCalendarEvent, AdminTrainingData } from '../../../models/admin-management.model';
import { AdminMonthComponent } from '../shared/admin-month.component';
import { adminError, displayName, endDate } from '../shared/admin-format';
@Component({
  selector: 'app-training-calendar',
  standalone: true,
  imports: [IconComponent, FormsModule, AdminMonthComponent],
  templateUrl: './training-calendar.component.html',
  styleUrl: '../shared/admin-page.scss',
})
export class TrainingCalendarComponent implements OnInit {
  data = signal<AdminTrainingData | null>(null);
  loading = signal(false);
  error = signal('');
  managerId = '';
  employeeId = '';
  status = '';
  readonly year = new Date().getFullYear();
  // 日历读取已授权的全公司数据，不改变任何课程或申请。
  // Read authorized organisation-wide data without modifying courses or applications.
  constructor(private readonly api: AdminManagementService) {}
  // 首次加载真实培训和假期。
  // Load real training and holidays on entry.
  ngOnInit(): void {
    void this.load();
  }
  // 保留加载错误，避免将接口失败显示成没有培训。
  // Preserve load errors instead of displaying failures as no training.
  async load(): Promise<void> {
    this.loading.set(true);
    this.error.set('');
    try {
      this.data.set(await firstValueFrom(this.api.training()));
    } catch (error) {
      this.error.set(adminError(error));
    } finally {
      this.loading.set(false);
    }
  }
  // 按真实 Manager 角色提供团队筛选。
  // Offer team filters based on actual Manager roles.
  get managers() {
    const result = [];
    for (const item of this.data()?.employees ?? [])
      for (const role of item.roles)
        if (role.roleName.toUpperCase() === 'MANAGER') {
          result.push(item);
          break;
        }
    return result;
  }
  // 公共假期仅用于排除非培训日，不作为培训日历中的事件展示。
  // Use public holidays only to exclude non-training days, not as visible training calendar events.
  get holidays(): AdminCalendarEvent[] {
    const result: AdminCalendarEvent[] = [];
    for (const item of this.data()?.holidays ?? [])
      result.push({
        key: 'holiday-' + item.holidayId,
        title: item.holidayName,
        start: item.holidayStartDate,
        end: endDate(item.holidayStartDate, item.holidayDuration),
        kind: 'HOLIDAY',
        detail: 'Public holiday',
      });
    return result;
  }
  // 仅展示已批准或已完成课程；拒绝和撤回的申请不代表员工离岗。
  // Show approved or completed training only; rejected and withdrawn requests do not mean the employee is away.
  get events(): AdminCalendarEvent[] {
    const result: AdminCalendarEvent[] = [];
    const data = this.data();
    if (!data) return result;
    for (const app of data.applications) {
      if (
        !['APPROVED', 'COMPLETED'].includes(app.applicationStatus) ||
        (this.status && app.applicationStatus !== this.status)
      )
        continue;
      const employee = data.employees.find(function (item) {
        return item.employeeId === app.employeeId;
      });
      if (this.employeeId && String(app.employeeId) !== this.employeeId) continue;
      if (this.managerId && String(employee?.reportingManagerId) !== this.managerId) continue;
      const batch = data.catalogue.batches.find(function (item) {
        return item.batchId === app.batchId;
      });
      if (!batch) continue;
      const course = data.catalogue.courses.find(function (item) {
        return item.courseId === batch.courseId;
      });
      const category = data.catalogue.categories.find(function (item) {
        return item.categoryId === course?.categoryId;
      });
      result.push({
        key: 'app-' + app.applicationId,
        courseId: batch.courseId,
        courseCode: batch.courseCode,
        title:
          (employee?.fullName ?? app.employeeNumber) +
          ' · ' +
          (course?.courseName ?? 'Course'),
        start: batch.startDate,
        end: endDate(batch.startDate, batch.duration),
        kind: category?.categoryName ?? 'EXTERNAL',
        workingOnly: true,
        detail:
          displayName(app.applicationStatus) +
          ' · ' +
          batch.startTime.slice(0, 5) +
          ' · ' +
          batch.trainingDays +
          ' training days · Batch Size: ' + (batch.enrolledCount ?? '—') + ' / ' + (batch.batchSize ?? '—') + ' (enrolled / maximum)',
      });
    }
    return result;
  }
}
