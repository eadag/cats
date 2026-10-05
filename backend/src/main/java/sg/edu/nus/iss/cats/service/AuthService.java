package sg.edu.nus.iss.cats.service;

import java.util.Optional;
import sg.edu.nus.iss.cats.entity.Employee;
import sg.edu.nus.iss.cats.enums.LoginMode;

public interface AuthService {
    // 验证账号密码和入口资格；凭证错误返回空结果，无入口权限时拒绝访问，不创建 Session。
    // Verify credentials and entrance eligibility; return empty for bad credentials or deny an unauthorized entrance without creating a session.
    Optional<Long> verifyCredentials(String username, String password, LoginMode loginMode);

    // 查询当前会话的员工，同时检查该员工仍具备当前入口的资格。
    // Load the session employee and check that they remain eligible for the current entrance.
    Employee getCurrentEmployee();

    // 取得当前会话已验证的登录入口，用于恢复前端页面状态。
    // Obtain the verified session entrance to restore frontend state.
    LoginMode getCurrentLoginMode();
}
