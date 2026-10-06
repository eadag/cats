package sg.edu.nus.iss.cats.service.support;

import java.util.Locale;
import sg.edu.nus.iss.cats.exception.AuthenticationRequiredException;
import org.springframework.stereotype.Component;
import sg.edu.nus.iss.cats.entity.Employee;
import sg.edu.nus.iss.cats.entity.Role;
import sg.edu.nus.iss.cats.enums.LoginMode;
import sg.edu.nus.iss.cats.repository.EmployeeRepository;
import sg.edu.nus.iss.cats.service.security.CurrentEmployeeProvider;

@Component
public class ServiceAccess {
    private final EmployeeRepository employees;
    private final CurrentEmployeeProvider currentEmployee;

    // 注入员工 Repository 和服务端会话身份提供器，集中执行权限检查。
    // Inject employee lookup and the server-session identity provider to centralize authorization.
    public ServiceAccess(EmployeeRepository employees, CurrentEmployeeProvider currentEmployee) {
        this.employees = employees;
        this.currentEmployee = currentEmployee;
    }

    // 每次重新读取员工角色并检查入口资格，撤销角色后旧会话不能继续获得原权限。
    // Reload assigned roles and verify entrance eligibility on each call so revoked roles cannot retain old permissions.
    public Employee current() {
        Long id = currentEmployee.getCurrentEmployeeId();
        ServiceChecks.id(id, "Current employee ID");
        Employee actor = ServiceChecks.found(employees.findById(id), "Current employee");
        // 每次受保护操作重新检查停用状态，旧登录会话也不能继续使用。
        // Recheck activation on each protected operation so existing sessions cannot retain access.
        if (!actor.getIsActive()) throw new AuthenticationRequiredException();
        if (!isModeAllowed(actor, getCurrentLoginMode())) {
            throw new SecurityException("The current login entrance is no longer available to this account");
        }
        return actor;
    }

    // 返回可信会话中的入口；只有 STAFF 和 ADMIN，不存在独立的 Manager 登录入口。
    // Return the trusted session entrance; only STAFF and ADMIN exist, with no separate Manager entrance.
    public LoginMode getCurrentLoginMode() {
        return currentEmployee.getCurrentLoginMode();
    }

    // 检查员工实际被分配的角色，也用于设置直属经理等数据校验；此方法不代表当前会话的权限。
    // Check an employee's assigned roles, including reporting-manager validation; this does not itself authorize the current session.
    public boolean hasRole(Employee employee, String roleName) {
        for (Role role : employee.getRoles()) {
            if (roleName.equals(role.getRoleName().strip().toUpperCase(Locale.ROOT))) return true;
        }
        return false;
    }

    // Staff 入口接受 Staff 或 Manager；Admin 入口只接受具有 Admin 角色的员工。
    // The Staff entrance accepts Staff or Manager roles; the Admin entrance requires the Admin role.
    public boolean isModeAllowed(Employee employee, LoginMode loginMode) {
        if (!employee.getIsActive()) return false;
        if (loginMode == LoginMode.STAFF) {
            return hasRole(employee, "STAFF") || hasRole(employee, "MANAGER");
        }
        if (loginMode == LoginMode.ADMIN) return hasRole(employee, "ADMIN");
        return false;
    }

    // 检查当前是否通过 Admin 入口登录，用于查看停用记录等管理员特权。
    // Check for a valid Admin session, including privileges such as viewing inactive records.
    public boolean isAdminSession() {
        current();
        return getCurrentLoginMode() == LoginMode.ADMIN;
    }

    // 系统维护必须使用 Admin 入口；拥有 Admin 角色但从 Staff 登录时也不能通过。
    // System maintenance requires the Admin entrance, even when a Staff-session account also owns the Admin role.
    public Employee admin() {
        Employee actor = current();
        if (getCurrentLoginMode() != LoginMode.ADMIN) throw new SecurityException("Admin entrance required");
        return actor;
    }

    // Staff 入口中的 Staff 和 Manager 都可使用个人培训功能，Manager 无需切换身份。
    // Both Staff and Manager roles in the Staff entrance may use personal training without switching identity.
    public Employee staff() {
        Employee actor = current();
        if (getCurrentLoginMode() != LoginMode.STAFF) throw new SecurityException("Staff entrance required");
        return actor;
    }

    // 审批需要 Staff 入口及 Manager 角色，与个人培训功能共用同一个登录会话。
    // Approval requires the Staff entrance and Manager role, sharing the same session as personal training.
    public Employee manager() {
        Employee actor = staff();
        if (!hasRole(actor, "MANAGER")) throw new SecurityException("Manager access required");
        return actor;
    }

    // 只允许操作属于当前员工的记录。
    // Permit changes only to records owned by the current employee.
    public void owner(Employee actor, Employee owner) {
        if (!actor.getEmployeeId().equals(owner.getEmployeeId())) {
            throw new SecurityException("You can only change your own record");
        }
    }

    // 从 Staff 入口执行经理查看或审批时，要求直属关系并禁止本人审批自己的记录。
    // Manager viewing or review requires the Staff entrance, a direct reporting relationship and a different record owner.
    public boolean directManager(Employee actor, Employee owner) {
        return getCurrentLoginMode() == LoginMode.STAFF
            && currentEmployee.getCurrentEmployeeId().equals(actor.getEmployeeId())
            && !actor.getEmployeeId().equals(owner.getEmployeeId())
            && hasRole(actor, "MANAGER") && owner.getReportingManager() != null
            && actor.getEmployeeId().equals(owner.getReportingManager().getEmployeeId());
    }

    // 审批前重新验证当前经理及直属关系，不能通过传入其他员工对象获得审批权限。
    // Recheck the current manager and reporting relationship before review; passing another employee cannot grant approval rights.
    public void review(Employee actor, Employee owner) {
        Employee reviewer = manager();
        if (!reviewer.getEmployeeId().equals(actor.getEmployeeId()) || !directManager(reviewer, owner)) {
            throw new SecurityException("Only the direct manager can review this record");
        }
    }

    // 本人可查看自己的记录；Staff 入口的直属经理及 Admin 入口的管理员可按职责查看他人记录。
    // Owners may view their records; Staff-session direct managers and Admin-session administrators may view others within their duties.
    public void view(Employee owner) {
        Employee actor = current();
        if (!actor.getEmployeeId().equals(owner.getEmployeeId())
                && getCurrentLoginMode() != LoginMode.ADMIN && !directManager(actor, owner)) {
            throw new SecurityException("You cannot view this employee's record");
        }
    }
}
