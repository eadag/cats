package sg.edu.nus.iss.cats.service;

import java.util.Optional;
import sg.edu.nus.iss.cats.entity.Employee;
import sg.edu.nus.iss.cats.enums.LoginMode;

public interface AuthService {
    // 验证账号密码和入口资格；凭证错误返回空结果，密码正确但账号停用时抛出专门异常，无入口权限时拒绝访问，不创建 Session。
    // Verify credentials and entrance eligibility; return empty for bad credentials, throw a dedicated exception for an inactive account after password verification, or deny an unauthorized entrance without creating a session.
    Optional<Long> verifyCredentials(String username, String password, LoginMode loginMode);

    // 查询当前会话的员工，同时检查该员工仍具备当前入口的资格。
    // Load the session employee and check that they remain eligible for the current entrance.
    Employee getCurrentEmployee();

    // 取得当前会话已验证的登录入口，用于恢复前端页面状态。
    // Obtain the verified session entrance to restore frontend state.
    LoginMode getCurrentLoginMode();
    // 验证本人当前密码，再确认新密码一致并保存新哈希；不改变用户名或角色。
    // Verify the owner's current password, confirm matching new passwords and save the new hash without changing username or roles.
    void changePassword(String currentPassword, String newPassword, String confirmPassword);
}
