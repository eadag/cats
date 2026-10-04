package sg.edu.nus.iss.cats.service.security;

import jakarta.servlet.http.HttpSession;
import org.springframework.stereotype.Component;
import org.springframework.web.context.request.RequestAttributes;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;
import sg.edu.nus.iss.cats.exception.AuthenticationRequiredException;

// 从服务器 Session 读取登录员工，接入现有 ServiceAccess；不接收前端声称的员工 ID。
// Read the signed-in employee from the server session for ServiceAccess, never from a client-claimed employee ID.
@Component
public class SessionCurrentEmployeeProvider implements CurrentEmployeeProvider {
    public static final String EMPLOYEE_ID_ATTRIBUTE = "cats.auth.employeeId";

    // 获取现有会话中的员工 ID；没有 HTTP 请求、没有会话或属性无效时要求重新登录。
    // Read the employee ID from an existing session; require login when the request, session or attribute is absent or invalid.
    @Override
    public Long getCurrentEmployeeId() {
        RequestAttributes attributes = RequestContextHolder.getRequestAttributes();
        if (!(attributes instanceof ServletRequestAttributes servletAttributes)) {
            throw new AuthenticationRequiredException();
        }

        // false 表示只读取已有会话，未登录访问不会自动创建新的空会话。
        // false reads only an existing session and avoids creating empty sessions for anonymous access.
        HttpSession session = servletAttributes.getRequest().getSession(false);
        if (session == null) {
            throw new AuthenticationRequiredException();
        }

        Object employeeId;
        try {
            employeeId = session.getAttribute(EMPLOYEE_ID_ATTRIBUTE);
        } catch (IllegalStateException error) {
            // 另一请求可能刚刚退出登录，导致当前会话在读取前失效。
            // Another request may have logged out and invalidated this session before it was read.
            throw new AuthenticationRequiredException();
        }
        if (!(employeeId instanceof Long id) || id <= 0) {
            throw new AuthenticationRequiredException();
        }
        return id;
    }
}
