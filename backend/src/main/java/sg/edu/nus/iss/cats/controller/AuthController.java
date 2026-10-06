package sg.edu.nus.iss.cats.controller;

import java.util.Optional;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpSession;
import jakarta.validation.Valid;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.GetMapping;
import sg.edu.nus.iss.cats.dto.response.AuthSessionResponse;
import sg.edu.nus.iss.cats.enums.LoginMode;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import sg.edu.nus.iss.cats.dto.request.LoginRequest;
import sg.edu.nus.iss.cats.dto.request.ChangePasswordRequest;
import sg.edu.nus.iss.cats.dto.response.LoginResponse;
import sg.edu.nus.iss.cats.service.AuthService;
import sg.edu.nus.iss.cats.service.security.SessionCurrentEmployeeProvider;

// 提供基础账号密码登录和退出接口，使用 Servlet Session 保存登录状态。
// Provide basic credential login and logout using a servlet session to retain signed-in state.
@RestController
@RequestMapping("/api/auth")
public class AuthController {
    private static final int SESSION_TIMEOUT_SECONDS = 30 * 60;
    private final AuthService authService;

    // 注入账号密码校验服务，Controller 不直接查询数据库或比较密码哈希。
    // Inject credential verification; the controller does not query the database or compare password hashes.
    public AuthController(AuthService authService) {
        this.authService = authService;
    }

    // 验证凭证与入口后创建会话；有效登录必须先退出，不能直接重新登录切换入口或账号。
    // Create a session after verifying credentials and entrance; an active login must log out before changing entrance or account.
    @PostMapping(value = "/login", consumes = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<LoginResponse> login(@Valid @RequestBody LoginRequest loginRequest,
            HttpServletRequest request) {
        if (hasAuthenticatedSession(request)) {
            throw new IllegalStateException("Log out before signing in again or changing the login entrance");
        }
        Optional<Long> employeeId = authService.verifyCredentials(
                loginRequest.username(), loginRequest.password(), loginRequest.loginMode());
        if (employeeId.isEmpty()) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                    .cacheControl(CacheControl.noStore())
                    .body(new LoginResponse(false, "Invalid username or password", null, false));
        }

        // 清理登录前的匿名或不完整会话；验证通过后同时保存员工 ID 和入口。
        // Replace anonymous or incomplete pre-login sessions and store both the verified employee ID and entrance.
        invalidateExistingSession(request);
        HttpSession session = request.getSession(true);
        session.setMaxInactiveInterval(SESSION_TIMEOUT_SECONDS);
        session.setAttribute(SessionCurrentEmployeeProvider.EMPLOYEE_ID_ATTRIBUTE, employeeId.get());
        session.setAttribute(SessionCurrentEmployeeProvider.LOGIN_MODE_ATTRIBUTE, loginRequest.loginMode());
        AuthSessionResponse identity = currentSession();
        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore())
                .body(new LoginResponse(true, "Login successful", identity.loginMode(), identity.canApprove()));
    }

    // 刷新页面时返回服务端确认的当前身份和审批菜单标记，响应不缓存。
    // Restore server-confirmed identity and approval-menu visibility after refresh without caching the response.
    @GetMapping("/me")
    public ResponseEntity<AuthSessionResponse> getCurrentSession() {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(currentSession());
    }

    // 经 Service 校验后转换会话响应，不直接在 Controller 查询数据库。
    // Map session data after service validation without querying the database in the controller.
    private AuthSessionResponse currentSession() {
        return AuthSessionResponse.from(authService.getCurrentEmployee(), authService.getCurrentLoginMode());
    }

    // 已存在完整登录会话时要求先退出；没有登录属性的匿名会话仍允许登录。
    // Require logout for a complete authenticated session while allowing sign-in from an anonymous session.
    private boolean hasAuthenticatedSession(HttpServletRequest request) {
        HttpSession session = request.getSession(false);
        if (session == null) return false;
        try {
            Object employeeId = session.getAttribute(SessionCurrentEmployeeProvider.EMPLOYEE_ID_ATTRIBUTE);
            boolean complete = employeeId instanceof Long id && id > 0
                    && session.getAttribute(SessionCurrentEmployeeProvider.LOGIN_MODE_ATTRIBUTE) instanceof LoginMode;
            if (!complete) return false;
            // 停用账号的旧会话不阻挡重新登录，仍须再次验证新凭证。
            // A disabled account's old session must not block sign-in; new credentials are still verified.
            try { authService.getCurrentEmployee(); }
            catch (sg.edu.nus.iss.cats.exception.AuthenticationRequiredException error) {
                invalidateExistingSession(request);
                return false;
            }
            return true;
        } catch (IllegalStateException error) {
            return false;
        }
    }

    // 业务事务成功保存新密码后才退出当前会话；校验失败保留原密码和会话。
    // Invalidate the current session only after the service commits the new password; validation failures retain the original password and session.
    @PostMapping(value = "/change-password", consumes = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<Void> changePassword(@Valid @RequestBody ChangePasswordRequest change,
            HttpServletRequest request) {
        authService.changePassword(change.currentPassword(), change.newPassword(), change.confirmPassword());
        invalidateExistingSession(request);
        return ResponseEntity.noContent().cacheControl(CacheControl.noStore()).build();
    }

    // 退出时使服务器会话失效；没有登录或重复退出也返回 204，不创建新会话。
    // Invalidate the server session on logout; return 204 even for anonymous or repeated logout without creating a session.
    @PostMapping("/logout")
    public ResponseEntity<Void> logout(HttpServletRequest request) {
        invalidateExistingSession(request);
        return ResponseEntity.noContent().cacheControl(CacheControl.noStore()).build();
    }

    // 清理已有会话；若另一请求已经使它失效，则视为已完成清理。
    // Clear an existing session; if another request has already invalidated it, cleanup is complete.
    private void invalidateExistingSession(HttpServletRequest request) {
        HttpSession session = request.getSession(false);
        if (session != null) {
            try {
                session.invalidate();
            } catch (IllegalStateException error) {
                // 会话已失效，无需再次处理。
                // The session is already invalid and needs no further action.
            }
        }
    }
}
