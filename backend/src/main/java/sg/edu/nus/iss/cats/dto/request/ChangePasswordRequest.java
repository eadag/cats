package sg.edu.nus.iss.cats.dto.request;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

// 密码仅作为请求输入，字节上限由业务层再次检查；不接收员工 ID。
// Accept passwords only as request input, rechecking byte limits in the service without accepting an employee ID.
public record ChangePasswordRequest(
    @NotBlank @Size(max = 72) String currentPassword,
    @NotBlank @Size(max = 72) String newPassword,
    @NotBlank @Size(max = 72) String confirmPassword
) {
    // 避免诊断输出意外打印任何密码。
    // Prevent diagnostic output from accidentally printing any password.
    @Override
    public String toString() { return "ChangePasswordRequest[passwords=REDACTED]"; }
}
