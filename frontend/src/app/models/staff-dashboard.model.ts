// 首页接口中的只读类型，金额与天数均来自后端。
// Read-only home API types; money and training days come from the backend.
export type TrainingStatus = 'APPLIED' | 'UPDATED' | 'APPROVED' | 'COMPLETED' | 'REJECTED' | 'CANCELLED' | 'DELETED';
export interface HomeTraining {
  applicationId: number;
  courseName: string;
  status: TrainingStatus;
  startDate: string;
  startTime: string;
  duration: number;
}
export interface HomeClaim {
  claimId: number;
  courseName: string;
  status: 'SUBMITTED' | 'APPROVED' | 'REJECTED' | 'REIMBURSED' | 'WITHDRAWN';
  amount: number;
  reimbursedAt: string | null;
}
export interface StaffDashboard {
  fullName: string;
  jobTitle: string | null;
  designationName: string;
  allowance: { remainingBudget: number; remainingDays: number; totalBudget: number; totalDays: number } | null;
  applications: HomeTraining[];
  claims: HomeClaim[];
}
export interface HomeHoliday {
  holidayId: number;
  holidayName: string;
  holidayStartDate: string;
  holidayDuration: number;
}
export interface CalendarEvent {
  key: string;
  name: string;
  kind: string;
  label: string;
  detail: string;
}
export interface CalendarDay {
  key: string;
  day: number;
  inMonth: boolean;
  weekend: boolean;
  today: boolean;
  events: CalendarEvent[];
}
