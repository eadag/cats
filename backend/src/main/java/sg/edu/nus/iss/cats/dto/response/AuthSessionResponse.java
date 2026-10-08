package sg.edu.nus.iss.cats.dto.response;

import com.fasterxml.jackson.annotation.JsonProperty;
import sg.edu.nus.iss.cats.support.BusinessNumber;
import sg.edu.nus.iss.cats.entity.Employee;
import sg.edu.nus.iss.cats.entity.Role;
import sg.edu.nus.iss.cats.enums.LoginMode;

// 返回当前员工、登录入口和审批菜单标记，不包含密码或 Session ID。
// Return the current employee, login entrance and approval-menu flag without passwords or session IDs.
public record AuthSessionResponse(Long employeeId, String fullName, LoginMode loginMode, boolean canApprove) {
    // 将已验证的员工映射为前端会话信息；菜单标记不代替后端业务权限检查。
    // Map a verified employee to frontend session data; the menu flag does not replace backend authorization.
    public static AuthSessionResponse from(Employee employee, LoginMode loginMode) {
        boolean canApprove = false;
        if (loginMode == LoginMode.STAFF) {
            for (Role role : employee.getRoles()) {
                if ("MANAGER".equalsIgnoreCase(role.getRoleName().strip())) {
                    canApprove = true;
                    break;
                }
            }
        }
        return new AuthSessionResponse(employee.getEmployeeId(), employee.getFullName(), loginMode, canApprove);
    }

    // 展示员工编号，关联查询继续使用数字主键。
    // Expose the employee number while keeping numeric keys for associations.
    @JsonProperty("employeeNumber")
    public String employeeNumber() { return BusinessNumber.employee(employeeId); }
}
