package sg.edu.nus.iss.cats.service.support;

import java.util.Locale;
import org.springframework.stereotype.Component;
import sg.edu.nus.iss.cats.entity.Employee;
import sg.edu.nus.iss.cats.entity.Role;
import sg.edu.nus.iss.cats.repository.EmployeeRepository;
import sg.edu.nus.iss.cats.service.security.CurrentEmployeeProvider;

@Component
public class ServiceAccess {
    private final EmployeeRepository employees;
    private final CurrentEmployeeProvider currentEmployee;

    // 通过构造器接收并保存所需的 Repository 或辅助组件，供当前员工查询和权限检查使用；依赖由 Spring 注入。
    // Receive and retain the repositories or helpers needed for current-employee lookup and permission checks; Spring supplies these dependencies.
    public ServiceAccess(EmployeeRepository employees, CurrentEmployeeProvider currentEmployee) {
        this.employees = employees;
        this.currentEmployee = currentEmployee;
    }

    // 从可信身份提供器取得当前员工 ID 并查询员工；身份未配置、ID 非法或员工不存在时拒绝继续。
    // Load the current employee using an ID from the trusted identity provider; fail for unconfigured identity, an invalid ID or a missing employee.
    public Employee current() {
        Long id = currentEmployee.getCurrentEmployeeId();
        ServiceChecks.id(id, "Current employee ID");
        return ServiceChecks.found(employees.findById(id), "Current employee");
    }

    // 遍历员工角色，按去除首尾空格并转为大写的角色名称匹配；调用方传入 STAFF、MANAGER 或 ADMIN 等大写名称。
    // Match the requested uppercase role name against the employee's trimmed, uppercased role names, such as STAFF, MANAGER or ADMIN.
    public boolean hasRole(Employee employee, String roleName) {
        for (Role role : employee.getRoles()) {
            if (roleName.equals(role.getRoleName().strip().toUpperCase(Locale.ROOT))) return true;
        }
        return false;
    }

    // 取得当前员工并要求 ADMIN 角色；通过后返回该员工，否则抛出权限异常。
    // Return the current employee only if they have the ADMIN role; otherwise throw a security exception.
    public Employee admin() {
        Employee actor = current();
        if (!hasRole(actor, "ADMIN")) throw new SecurityException("Admin access required");
        return actor;
    }

    // 取得当前员工并要求 STAFF 或 MANAGER 角色，让经理也能使用个人课程申请功能。
    // Return the current employee when they have STAFF or MANAGER, allowing managers to use personal training features too.
    public Employee staff() {
        Employee actor = current();
        if (!hasRole(actor, "STAFF") && !hasRole(actor, "MANAGER"))
            throw new SecurityException("Staff access required");
        return actor;
    }

    // 取得当前员工并要求 MANAGER 角色；没有经理权限则抛出异常。
    // Return the current employee only when they have MANAGER, failing otherwise.
    public Employee manager() {
        Employee actor = current();
        if (!hasRole(actor, "MANAGER")) throw new SecurityException("Manager access required");
        return actor;
    }

    // 比较操作者和记录所属员工的 ID；不相同时拒绝修改他人的记录。
    // Compare the actor's ID with the record owner's ID and reject changes to another employee's record.
    public void owner(Employee actor, Employee owner) {
        if (!actor.getEmployeeId().equals(owner.getEmployeeId()))
            throw new SecurityException("You can only change your own record");
    }

    // 检查操作者有 MANAGER 角色，且正是记录所属员工的直属经理；本人不能成为自己的审批人。
    // Check that the actor has MANAGER and is the owner's direct reporting manager, excluding self-review.
    public boolean directManager(Employee actor, Employee owner) {
        return !actor.getEmployeeId().equals(owner.getEmployeeId())
            && hasRole(actor, "MANAGER") && owner.getReportingManager() != null
            && actor.getEmployeeId().equals(owner.getReportingManager().getEmployeeId());
    }

    // 复用直属经理检查来限制审批权限；不满足条件时抛出权限异常。
    // Enforce review permission using the direct-manager check and throw a security exception when it fails.
    public void review(Employee actor, Employee owner) {
        if (!directManager(actor, owner)) throw new SecurityException("Only the direct manager can review this record");
    }

    // 允许员工本人、其直属经理或 ADMIN 查看记录；其他身份一律拒绝。
    // Allow the owner, their direct manager or an ADMIN to view a record, rejecting other callers.
    public void view(Employee owner) {
        Employee actor = current();
        if (!actor.getEmployeeId().equals(owner.getEmployeeId())
                && !hasRole(actor, "ADMIN") && !directManager(actor, owner))
            throw new SecurityException("You cannot view this employee's record");
    }
}
