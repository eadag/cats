// 余额为 null 表示尚未分配，不应当显示为真实的零余额。
// A null balance means not yet allocated and must not be displayed as an actual zero.
export interface TeamMemberTraining {
  employeeId: number; employeeNumber: string;
  fullName: string;
  designationName: string;
  remainingBudget: number | null;
  remainingDays: number | null;
  reimbursedThisYear: number;
}
export interface TeamTrainingOverview {
  year: number;
  members: TeamMemberTraining[];
}
export interface TeamTrainingRecord {
  courseId: number;
  courseCode: string;
  applicationId: number;
  applicationNumber: string;
  courseName: string;
  domainName: string;
  categoryName: string;
  providerName: string;
  startDate: string;
  endDate: string;
  startTime: string;
  trainingDays: number;
  courseFee: number;
  status: 'APPROVED' | 'COMPLETED';
  justification: string;
  dissemination: string | null;
  experienceComments: string | null;
  completedAt: string | null;
}
export interface TeamTrainingDetail {
  year: number;
  member: TeamMemberTraining;
  records: TeamTrainingRecord[];
}
