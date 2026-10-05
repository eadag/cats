package sg.edu.nus.iss.cats.dto.request;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import sg.edu.nus.iss.cats.enums.LoginMode;
import jakarta.validation.constraints.Size;

// 接收账号密码和所选入口；入口必须经后端核对，员工 ID 和实际角色由数据库确定。
// Accept credentials and the requested entrance; verify the entrance and obtain identity and assigned roles from the database.
public record LoginRequest(
    @NotBlank @Size(max = 255) String username,
    @NotBlank @Size(max = 72) String password,
    @NotNull LoginMode loginMode
) {
    // 覆盖 record 的默认文本表示，避免调试日志打印原始密码。
    // Override the default record representation so diagnostic logs do not print the raw password.
    @Override
    public String toString() {
        return "LoginRequest[password=REDACTED]";
    }
}
