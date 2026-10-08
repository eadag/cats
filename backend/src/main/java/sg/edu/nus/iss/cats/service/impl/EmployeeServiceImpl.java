package sg.edu.nus.iss.cats.service.impl;

import java.util.*;
import java.math.BigDecimal;
import java.time.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import jakarta.persistence.EntityNotFoundException;
import sg.edu.nus.iss.cats.entity.*;
import sg.edu.nus.iss.cats.enums.*;
import sg.edu.nus.iss.cats.repository.*;
import sg.edu.nus.iss.cats.service.*;
import sg.edu.nus.iss.cats.service.support.*;
import sg.edu.nus.iss.cats.service.model.MyProfileDetails;

@Service
@Transactional(readOnly = true)
public class EmployeeServiceImpl implements EmployeeService {
    private final EmployeeRepository employees;
    private final DesignationRepository designations;
    private final RoleRepository roles;
    private final ServiceAccess access;
    private final EmployeeTrainingBalanceRepository balances;

    // 通过构造器接收并保存所需的 Repository 或辅助组件，供员工资料、角色及汇报关系维护使用；依赖由 Spring 注入。
    // Receive and retain the repositories or helpers needed for employee, role and reporting-line maintenance; Spring supplies these dependencies.
    public EmployeeServiceImpl(EmployeeRepository employees, DesignationRepository designations, RoleRepository roles, ServiceAccess access, EmployeeTrainingBalanceRepository balances) {
        this.employees = employees;
        this.designations = designations;
        this.roles = roles;
        this.access = access;
        this.balances = balances;
    }

    // 取得经过身份验证的当前员工资料，不从前端传入的员工 ID 判断身份。
    // Return the authenticated employee's profile without treating a client-supplied employee ID as identity.
    @Override
    public Employee getMyProfile() { return access.current(); }
    // 在只读事务中整理本人关联资料；查看页面不会创建或重置培训余额。
    // Map personal relationships inside a read-only transaction; viewing never creates or resets a balance.
    @Override
    public MyProfileDetails getMyProfileDetails() {
        Employee employee = access.current();
        Designation designation = employee.getDesignation();
        Employee manager = employee.getReportingManager();
        EmployeeTrainingBalance balance = balances.findById(employee.getEmployeeId()).orElse(null);
        MyProfileDetails.Allowance allowance = null;
        if (balance != null) {
            Designation budgetDesignation = balance.getBudgetDesignation();
            allowance = new MyProfileDetails.Allowance(balance.getRemainingBalance(), balance.getRemainingDays(),
                    budgetDesignation.getAnnualEntitledBudget(), budgetDesignation.getAnnualEntitledDays(),
                    budgetDesignation.getDesignationName());
        }
        return new MyProfileDetails(employee.getEmployeeId(), employee.getUsername(), employee.getFullName(), employee.getEmail(),
                employee.getJobTitle(), designation.getDesignationName(), manager == null ? null : manager.getFullName(),
                designation.getAnnualEntitledBudget(), designation.getAnnualEntitledDays(), allowance);
    }

    // 查询指定员工资料；仅本人、其直属经理或管理员可以查看。
    // Return an employee's profile only to that employee, their direct manager or an admin.
    @Override
    public Employee getEmployeeById(Long employeeId) {
        Employee employee = find(employeeId); access.view(employee); return employee;
    }
    // 管理员查询全部员工资料，用于账号及组织关系维护。
    // Let an admin list all employees for account and reporting-line maintenance.
    @Override
    public List<Employee> getAllEmployees() { access.admin(); return employees.findAll(); }
    // 检查 MANAGER 权限后，查询当前经理的直属员工，不递归查询更下层人员。
    // Require the MANAGER role and list the current manager's direct reports without recursively including lower levels.
    @Override
    public List<Employee> getMySubordinates() {
        return employees.findByReportingManager_EmployeeId(access.manager().getEmployeeId());
    }
    // 管理员创建员工并关联职位分类、经理和至少一个角色；检查用户名重复，encodedPassword 必须由后端密码编码器预先哈希。
    // Let an admin create an employee with a designation, optional manager and at least one role; reject duplicate usernames and require encodedPassword to be hashed by the backend password encoder beforehand.
    @Override
    @Transactional
    public Employee createEmployee(String username, String encodedPassword, String fullName, String email,
            String jobTitle, Long designationId, Long managerId, Set<String> roleIds) {
        access.admin(); employees.lockHierarchy();
        username = ServiceChecks.text(username, "Username", 255);
        if (employees.existsByUsername(username)) throw new IllegalArgumentException("Username already exists");
        ServiceChecks.id(designationId, "Designation ID");
        Designation designation = ServiceChecks.found(designations.findById(designationId), "Designation");
        Employee manager = findManager(managerId);
        Employee employee = new Employee(username, encodedPassword, fullName, email, jobTitle, manager, designation);
        if (roleIds == null || roleIds.isEmpty()) throw new IllegalArgumentException("At least one role is required");
        for (String roleId : roleIds) employee.addRole(findRole(roleId));
        return employees.save(employee);
    }
    // 管理员更新员工姓名、邮箱、具体岗位和职位分类；改变职位分类不会自动重置培训余额。
    // Let an admin update an employee's name, email, job title and designation without automatically resetting the training balance.
    @Override
    @Transactional
    public Employee updateEmployee(Long employeeId, String fullName, String email, String jobTitle, Long designationId) {
        access.admin(); employees.lockHierarchy();
        Employee employee = find(employeeId);
        ServiceChecks.id(designationId, "Designation ID");
        Designation designation = ServiceChecks.found(designations.findById(designationId), "Designation");
        employee.setFullName(fullName); employee.setEmail(email); employee.setJobTitle(jobTitle); employee.setDesignation(designation);
        // 修改职位分类不会自动重置当前培训余额。
        // Changing a designation does not silently reset the current balance.
        return employees.save(employee);
    }
    // 管理员设置直属经理；managerId 为 null 时清空经理关联，否则要求 MANAGER 角色且汇报链不能出现循环。
    // Let an admin set the direct manager; null clears the association, otherwise require the MANAGER role and reject reporting cycles.
    @Override
    @Transactional
    public void setReportingManager(Long employeeId, Long managerId) {
        access.admin(); employees.lockHierarchy();
        Employee employee = find(employeeId); Employee manager = findManager(managerId);
        Set<Long> visited = new HashSet<>(); Employee cursor = manager;
        while (cursor != null) {
            if (cursor.getEmployeeId().equals(employeeId) || !visited.add(cursor.getEmployeeId()))
                throw new IllegalArgumentException("Reporting hierarchy must not contain a cycle");
            cursor = cursor.getReportingManager();
        }
        employee.setReportingManager(manager);
    }
    // 管理员为员工分配已有系统角色，在事务中更新员工与角色的关联。
    // Let an admin assign an existing system role to an employee within a transaction.
    @Override
    @Transactional
    public void assignRole(Long employeeId, String roleId) {
        access.admin(); employees.lockHierarchy(); find(employeeId).addRole(findRole(roleId));
    }
    // 管理员移除员工角色；不能移除最后一个角色、有直属员工的经理角色，或当前管理员自己的 ADMIN 角色。
    // Let an admin remove a role, except the employee's last role, a manager role with direct reports or the caller's own ADMIN role.
    @Override
    @Transactional
    public void removeRole(Long employeeId, String roleId) {
        Employee actor = access.admin(); employees.lockHierarchy();
        Employee employee = find(employeeId); Role role = findRole(roleId);
        boolean assigned = false;
        for (Role current : employee.getRoles()) if (current.getRoleId().equals(roleId)) assigned = true;
        if (!assigned) return;
        if (employee.getRoles().size() == 1) throw new IllegalStateException("An employee must retain at least one role");
        if ("MANAGER".equalsIgnoreCase(role.getRoleName()) && !employees.findByReportingManager_EmployeeId(employeeId).isEmpty())
            throw new IllegalStateException("Reassign subordinates before removing the manager role");
        if ("ADMIN".equalsIgnoreCase(role.getRoleName()) && actor.getEmployeeId().equals(employeeId))
            throw new IllegalStateException("An admin cannot remove their own admin role");
        employee.removeRole(role);
    }
    // 禁止停用自己；先转移在职下属，停用不删除或自动结算任何历史业务。
    // Prevent self-deactivation and require active reports to be reassigned; retain all records without automatic settlement.
    @Override
    @Transactional
    public void deactivateEmployee(Long employeeId) {
        Employee actor = access.admin();
        employees.lockHierarchy();
        Employee employee = find(employeeId);
        if (actor.getEmployeeId().equals(employeeId))
            throw new IllegalStateException("An admin cannot deactivate their own account");
        if (!employee.getIsActive()) return;
        for (Employee subordinate : employees.findByReportingManager_EmployeeId(employeeId)) {
            if (subordinate.getIsActive())
                throw new IllegalStateException("Reassign active direct reports before deactivating this employee");
        }
        employee.deactivate();
    }

    // 校验员工 ID 并读取员工记录，不存在时抛出异常；具体操作权限由外层业务方法检查。
    // Validate the employee ID and load the employee or fail if missing; the outer business method checks operation permissions.
    private Employee find(Long id) {
        ServiceChecks.id(id, "Employee ID"); return ServiceChecks.found(employees.findById(id), "Employee");
    }
    // 经理 ID 为 null 时返回 null；否则查询员工并要求其拥有 MANAGER 角色。
    // Return null for a null manager ID; otherwise load the employee and require the MANAGER role.
    private Employee findManager(Long id) {
        if (id == null) return null;
        Employee manager = find(id);
        if (!manager.getIsActive()) throw new IllegalArgumentException("Reporting manager must be active");
        if (!access.hasRole(manager, "MANAGER")) throw new IllegalArgumentException("Reporting manager must have the manager role");
        return manager;
    }
    // 检查角色 ID 非空并查询角色，不存在时抛出异常；不会自动创建新角色。
    // Require a nonblank role ID and load the role or fail if missing, without creating a new role.
    private Role findRole(String id) {
        return ServiceChecks.found(roles.findById(ServiceChecks.text(id, "Role ID", 255)), "Role");
    }

}
