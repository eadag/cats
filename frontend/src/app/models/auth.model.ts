// 登录入口只有 Staff 和 Admin，经理也使用 Staff 入口。
// Login has only Staff and Admin entrances; managers also use Staff.
export type LoginMode = 'STAFF' | 'ADMIN';

// 登录时发送给后端的数据。
// Data sent to the backend when signing in.
export interface LoginRequest {
  username: string;
  password: string;
  loginMode: LoginMode;
}

// 后端返回的登录结果；失败时登录入口为 null。
// Login result returned by the backend; the entrance is null on failure.
export interface LoginResponse {
  valid: boolean;
  message: string;
  loginMode: LoginMode | null;
  canApprove: boolean;
}

// 当前登录会话的信息，用于刷新页面后恢复身份和菜单。
// Current session information used to restore identity and menus after a page refresh.
export interface AuthSessionResponse {
  employeeId: number; employeeNumber: string;
  fullName: string;
  loginMode: LoginMode;
  canApprove: boolean;
}