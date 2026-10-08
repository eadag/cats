import type { TrainingStatus } from './staff-dashboard.model';

// 个人申请及已完成课程共用的只读记录。
// Read-only records shared by personal applications and completed course history.
export interface PersonalApplication {
  courseId: number;
  courseCode: string;
  applicationId: number;
  applicationNumber: string;
  courseName: string;
  domainName: string;
  categoryName: string;
  providerName: string;
  startDate: string;
  startTime: string;
  trainingDays: number;
  courseFee: number;
  // 当前批次的最大人数，不代表剩余名额。
  // Current maximum participants, not available seats.
  batchSize: number;
  // 实际占用名额，由后端按有效申请统计。
  // Occupied seats counted by the backend from qualifying applications.
  enrolledCount: number;
  status: TrainingStatus;
  justification: string;
  dissemination: string | null;
  reviewComment: string | null;
  satisfactionRating?: number | null;
  experienceComments: string | null;
  submittedAt: string;
  completedAt: string | null;
  version: number;
  canEdit: boolean;
  canWithdraw: boolean;
  canComplete: boolean;
}

// 完成接口返回的字段用于更新列表；课程名称等详情沿用当前记录。
// Completion response fields update the list while retaining the current course details.
export interface ApplicationCompletion {
  applicationId: number;
  applicationNumber: string;
  applicationStatus: TrainingStatus;
  satisfactionRating?: number | null;
  experienceComments: string;
  completedAt: string;
  version: number;
}

// 新申请成功后使用服务端返回的编号和状态，不推测保存结果。
// Use the server-issued ID and status after submission rather than assuming persistence.
export interface ApplicationSubmission {
  applicationId: number;
  applicationNumber: string;
  batchId: number;
  applicationStatus: TrainingStatus;
}
