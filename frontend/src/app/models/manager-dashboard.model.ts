import type { TrainingStatus } from './staff-dashboard.model';

// 经理首页只接收直属团队的展示数据，不包含密码或员工私人余额。
// The manager dashboard receives direct-team display data without passwords or personal balances.
export interface TeamTraining {
  courseId: number;
  courseCode: string;
  applicationId: number;
  applicationNumber: string;
  employeeId: number; employeeNumber: string;
  employeeName: string;
  courseName: string;
  status: TrainingStatus;
  startDate: string;
  endDate: string;
  startTime: string;
  duration: number;
}
export interface ManagerDashboard {
  fullName: string;
  pendingClaims: number;
  applications: TeamTraining[];
}
