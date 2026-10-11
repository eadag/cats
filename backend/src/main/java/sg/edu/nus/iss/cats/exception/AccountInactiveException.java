package sg.edu.nus.iss.cats.exception;

// 区分密码已验证但账号停用的登录请求，不创建登录会话。
// Distinguish verified credentials for an inactive account without creating a login session.
public class AccountInactiveException extends SecurityException {
    private static final long serialVersionUID = 1L;

    // 使用固定英文提示，引导员工联系管理员处理账号状态。
    // Use a fixed English message directing the employee to their administrator.
    public AccountInactiveException() {
        super("Your account is inactive. Please contact your administrator.");
    }
}
