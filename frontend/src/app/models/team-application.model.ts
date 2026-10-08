import type { TrainingStatus } from './staff-dashboard.model';

// 直属团队的只读申请详情；审批决定与申请当前状态分开显示。
// Read-only direct-team application details, separating the review decision from the current application state.
export interface TeamApplication {
  employeeId: number;
  employeeNumber: string;
  courseId: number;
  courseCode: string;
  applicationId: number;
  applicationNumber: string;
  employeeName: string;
  courseName: string;
  domainName: string;
  categoryName: string;
  providerName: string;
  startDate: string;
  endDate: string;
  startTime: string;
  trainingDays: number;
  courseFee: number;
  // 前端按员工 ID 合并团队接口的当前余额；缺失时保持为空，不视为零。
  // Merge current team balances by employee ID in the frontend; missing values are not zero.
  remainingBudget?: number | null;
  remainingDays?: number | null;
  status: TrainingStatus;
  justification: string;
  dissemination: string | null;
  submittedAt: string;
  reviewedAt: string | null;
  reviewerName: string | null;
  reviewComment: string | null;
  decision: 'APPROVED' | 'REJECTED' | null;
  version: number;
  canApprove: boolean;
}
