// 员工管理使用公开响应字段，不包含密码哈希。
// Employee administration uses public response fields without password hashes.
export interface EmployeeRole { roleId: string; roleName: string; }
export interface EmployeeDesignation {
  designationId: number; designationName: string;
  annualEntitledBudget: number; annualEntitledDays: number;
}
export interface AdminEmployee {
  employeeId: number; employeeNumber: string; username: string; fullName: string; email: string; jobTitle: string;
  isActive: boolean; reportingManagerId: number | null; designationId: number;
  roles: EmployeeRole[]; createdAt: string; updatedAt: string;
}
export interface TrainingBalance {
  employeeId: number; employeeNumber: string; budgetDesignationId: number; remainingBalance: number; remainingDays: number;
  createdAt: string; updatedAt: string;
}
// 读取失败与未初始化分开，防止把接口错误显示成零余额。
// Keep failed reads separate from missing balances instead of displaying errors as zero.
export interface EmployeeRow {
  employee: AdminEmployee; balance: TrainingBalance | null; balanceFailed: boolean;
}
export interface EmployeeDirectory {
  rows: EmployeeRow[]; designations: EmployeeDesignation[]; roles: EmployeeRole[]; currentId: number;
}
export interface EmployeeDetailsInput {
  fullName: string; email: string; jobTitle: string; designationId: number | null;
}
export interface CreateEmployeeInput extends EmployeeDetailsInput {
  username: string; password: string; reportingManagerId: number | null; roleIds: string[];
}
