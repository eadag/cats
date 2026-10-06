// 所有数字均来自后端汇总，余额参考值不是年度实际支出。
// Every number comes from the backend summary; the balance reference is not actual annual spending.
export interface AdminHome {
  fullName: string;
  today: string;
  summary: { employees: number; activeCourses: number; openBatches: number; pendingApplications: number; claimsAwaitingReimbursement: number };
  budget: { remaining: number; referenceEntitlement: number; allocatedEmployees: number };
  alerts: { missingReportingManager: number; missingBalance: number; nextYearHolidaysMissing: boolean; batchesStartingSoon: number };
  activities: AdminActivity[];
}
export interface AdminActivity { key: string; occurredAt: string; kind: string; description: string; }
