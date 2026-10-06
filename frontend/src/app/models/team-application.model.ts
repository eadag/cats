import type { TrainingStatus } from './staff-dashboard.model';

// 直属团队的只读申请详情；审批决定与申请当前状态分开显示。
// Read-only direct-team application details, separating the review decision from the current application state.
export interface TeamApplication {
  applicationId: number;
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
