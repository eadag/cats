// 当前登录员工的只读资料，缺少经理或余额时保留 null。
// Read-only current employee details, preserving null for an unassigned manager or balance.
export interface MyProfile {
  employeeId: number;
  employeeNumber: string;
  username: string;
  fullName: string;
  email: string;
  jobTitle: string;
  designationName: string;
  reportingManagerName: string | null;
  annualBudget: number;
  annualTrainingDays: number;
  allowance: {
    remainingBudget: number;
    remainingDays: number;
    totalBudget: number;
    totalDays: number;
    designationName: string;
  } | null;
}

// 密码仅用于本次请求，不写入浏览器存储。
// Passwords are used only for this request and never saved in browser storage.
export interface ChangePasswordRequest {
  currentPassword: string;
  newPassword: string;
  confirmPassword: string;
}
