package sg.edu.nus.iss.cats.dto.request;

import jakarta.validation.constraints.*;

// 接收管理员可修改的员工资料，不包含角色、密码和用户名。
// Accept editable employee details without roles, passwords or usernames.
public record UpdateEmployeeRequest(
    @NotBlank @Size(max = 255) String fullName,
    @NotBlank @Email @Size(max = 255) String email,
    @NotBlank @Size(max = 255) String jobTitle,
    @NotNull @Positive Long designationId
) {}
