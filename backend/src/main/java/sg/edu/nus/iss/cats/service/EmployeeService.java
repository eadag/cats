package sg.edu.nus.iss.cats.service;

import java.util.List;
import java.util.Set;
import java.math.BigDecimal;
import java.time.*;
import sg.edu.nus.iss.cats.entity.*;
import sg.edu.nus.iss.cats.service.model.*;

public interface EmployeeService {
    // 取得经过身份验证的当前员工资料，不从前端传入的员工 ID 判断身份。
    // Return the authenticated employee's profile without treating a client-supplied employee ID as identity.
    Employee getMyProfile();
    // 查询本人的经理、职位标准额度和已分配余额，不接收目标员工 ID。
    // Read the current employee's manager, designation entitlement and balance without a target employee ID.
    MyProfileDetails getMyProfileDetails();
    // 查询指定员工资料；仅本人、其直属经理或管理员可以查看。
    // Return an employee's profile only to that employee, their direct manager or an admin.
    Employee getEmployeeById(Long employeeId);
    // 管理员查询全部员工资料，用于账号及组织关系维护。
    // Let an admin list all employees for account and reporting-line maintenance.
    List<Employee> getAllEmployees();
    // 检查 MANAGER 权限后，查询当前经理的直属员工，不递归查询更下层人员。
    // Require the MANAGER role and list the current manager's direct reports without recursively including lower levels.
    List<Employee> getMySubordinates();

    // 管理员创建员工并关联职位分类、经理和至少一个角色；检查用户名重复，encodedPassword 必须由后端密码编码器预先哈希。
    // Let an admin create an employee with a designation, optional manager and at least one role; reject duplicate usernames and require encodedPassword to be hashed by the backend password encoder beforehand.
    Employee createEmployee(String username, String encodedPassword, String fullName, String email,
            String jobTitle, Long designationId, Long managerId, Set<String> roleIds);
    // 管理员更新员工姓名、邮箱、具体岗位和职位分类；改变职位分类不会自动重置培训余额。
    // Let an admin update an employee's name, email, job title and designation without automatically resetting the training balance.
    Employee updateEmployee(Long employeeId, String fullName, String email, String jobTitle, Long designationId);
    // 管理员设置直属经理；managerId 为 null 时清空经理关联，否则要求 MANAGER 角色且汇报链不能出现循环。
    // Let an admin set the direct manager; null clears the association, otherwise require the MANAGER role and reject reporting cycles.
    void setReportingManager(Long employeeId, Long managerId);
    // 管理员为员工分配已有系统角色，在事务中更新员工与角色的关联。
    // Let an admin assign an existing system role to an employee within a transaction.
    void assignRole(Long employeeId, String roleId);
    // 管理员移除员工角色；不能移除最后一个角色、有直属员工的经理角色，或当前管理员自己的 ADMIN 角色。
    // Let an admin remove a role, except the employee's last role, a manager role with direct reports or the caller's own ADMIN role.
    void removeRole(Long employeeId, String roleId);

    // 管理员停用员工账号，保留角色、余额和全部历史记录。
    // Let an admin deactivate an account while retaining roles, balances and all history.
    void deactivateEmployee(Long employeeId);
}
