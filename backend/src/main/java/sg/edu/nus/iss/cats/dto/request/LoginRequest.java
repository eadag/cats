package sg.edu.nus.iss.cats.dto.request;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

// 只接收用户名和原始密码；员工 ID 和角色不能由登录请求指定。
// Accept only a username and raw password; login input cannot choose the employee ID or roles.
public record LoginRequest(
    @NotBlank @Size(max = 255) String username,
    @NotBlank @Size(max = 72) String password
) {
    // 覆盖 record 的默认文本表示，避免调试日志打印原始密码。
    // Override the default record representation so diagnostic logs do not print the raw password.
    @Override
    public String toString() {
        return "LoginRequest[password=REDACTED]";
    }
}
