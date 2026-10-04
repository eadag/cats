package sg.edu.nus.iss.cats.dto.request;

import jakarta.validation.constraints.*;
import java.util.Set;

// 接收新增员工资料；密码仅作为输入，不接收前端提供的哈希或当前用户身份。
// Accept new employee details; the password is input only, not a client-supplied hash or caller identity.
public record CreateEmployeeRequest(
    @NotBlank @Size(max = 255) String username,
    @NotBlank @Size(max = 72) String password,
    @NotBlank @Size(max = 255) String fullName,
    @NotBlank @Email @Size(max = 255) String email,
    @NotBlank @Size(max = 255) String jobTitle,
    @NotNull @Positive Long designationId,
    @Positive Long reportingManagerId,
    @NotEmpty Set<@NotBlank @Size(max = 255) String> roleIds
) {
    // 调试时隐藏密码，避免 record 默认输出把密码写进日志。
    // Hide the password in diagnostic output instead of using the default record representation.
    @Override
    public String toString() {
        return "CreateEmployeeRequest[password=REDACTED]";
    }
}
