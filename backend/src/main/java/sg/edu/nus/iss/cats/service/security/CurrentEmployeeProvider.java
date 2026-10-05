package sg.edu.nus.iss.cats.service.security;

import sg.edu.nus.iss.cats.enums.LoginMode;

public interface CurrentEmployeeProvider {
    // 从已验证的服务端会话取得员工 ID，不接收业务请求自行声明的身份。
    // Obtain the employee ID from a verified server session, never from an identity claimed in a business request.
    Long getCurrentEmployeeId();

    // 从同一会话取得 Staff 或 Admin 入口；Manager 通过 Staff 入口使用个人和审批功能。
    // Read the Staff or Admin entrance from the same session; managers use Staff for personal and approval features.
    LoginMode getCurrentLoginMode();
}
