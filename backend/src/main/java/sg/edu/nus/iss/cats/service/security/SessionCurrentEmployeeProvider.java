package sg.edu.nus.iss.cats.service.security;

import jakarta.servlet.http.HttpSession;
import org.springframework.stereotype.Component;
import org.springframework.web.context.request.RequestAttributes;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;
import sg.edu.nus.iss.cats.enums.LoginMode;
import sg.edu.nus.iss.cats.exception.AuthenticationRequiredException;

// 只读取服务端已验证的员工 ID 和入口，不从请求头、URL 或参数中切换会话身份。
// Read only the verified server-side employee ID and entrance; headers, URLs and parameters cannot switch session identity.
@Component
public class SessionCurrentEmployeeProvider implements CurrentEmployeeProvider {
    public static final String EMPLOYEE_ID_ATTRIBUTE = "cats.auth.employeeId";
    public static final String LOGIN_MODE_ATTRIBUTE = "cats.auth.loginMode";

    // 获取当前员工 ID；缺少员工或入口信息的会话都必须重新登录。
    // Obtain the current employee ID; sessions missing either identity or entrance require sign-in.
    @Override
    public Long getCurrentEmployeeId() {
        return (Long) readSessionAttribute(EMPLOYEE_ID_ATTRIBUTE);
    }

    // 返回登录时保存的入口，不根据员工角色自动切换入口。
    // Return the entrance saved at login without switching it automatically based on assigned roles.
    @Override
    public LoginMode getCurrentLoginMode() {
        return (LoginMode) readSessionAttribute(LOGIN_MODE_ATTRIBUTE);
    }

    // 同时验证两个会话属性；匿名请求不创建空会话，退出造成的失效统一返回未登录。
    // Validate both session attributes; anonymous requests create no empty session and concurrent logout is treated as signed out.
    private Object readSessionAttribute(String name) {
        RequestAttributes attributes = RequestContextHolder.getRequestAttributes();
        if (!(attributes instanceof ServletRequestAttributes servletAttributes)) {
            throw new AuthenticationRequiredException();
        }
        HttpSession session = servletAttributes.getRequest().getSession(false);
        if (session == null) throw new AuthenticationRequiredException();
        try {
            Object employeeId = session.getAttribute(EMPLOYEE_ID_ATTRIBUTE);
            Object loginMode = session.getAttribute(LOGIN_MODE_ATTRIBUTE);
            if (!(employeeId instanceof Long id) || id <= 0 || !(loginMode instanceof LoginMode)) {
                throw new AuthenticationRequiredException();
            }
            if (EMPLOYEE_ID_ATTRIBUTE.equals(name)) return employeeId;
            return loginMode;
        } catch (IllegalStateException error) {
            throw new AuthenticationRequiredException();
        }
    }
}
