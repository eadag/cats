package sg.edu.nus.iss.cats.exception;

// 区分未登录与已登录但无操作权限：前者返回 401，后者仍返回 403。
// Distinguish an absent login (401) from insufficient permissions for a signed-in user (403).
public class AuthenticationRequiredException extends SecurityException {
    private static final long serialVersionUID = 1L;

    // 使用固定提示，不包含用户名、密码或会话信息。
    // Use a fixed message without usernames, passwords or session information.
    public AuthenticationRequiredException() {
        super("Please log in to continue");
    }
}
