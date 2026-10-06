// 个人页面只显示用户名，不接收或显示密码哈希。
// Display only the username without accepting or exposing password hashes.
export interface MyProfile { username: string; }

// 密码仅用于本次请求，不写入浏览器存储。
// Passwords are used only for this request and never saved in browser storage.
export interface ChangePasswordRequest {
  currentPassword: string;
  newPassword: string;
  confirmPassword: string;
}
