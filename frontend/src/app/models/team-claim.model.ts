import type { CourseFeeClaim } from './course-fee-claim.model';
import type { TeamApplication } from './team-application.model';

// 合并已有的团队报销和申请详情；已支付仍保留原批准决定。
// Combine existing team claims and application details, retaining approval after reimbursement.
export interface TeamClaim extends CourseFeeClaim {
  application: TeamApplication;
  decision: 'APPROVED' | 'REJECTED' | null;
}
