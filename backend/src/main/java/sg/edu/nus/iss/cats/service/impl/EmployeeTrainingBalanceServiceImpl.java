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

@Service
@Transactional(readOnly = true)
public class EmployeeTrainingBalanceServiceImpl implements EmployeeTrainingBalanceService {
    private final EmployeeTrainingBalanceRepository balances;
    private final EmployeeRepository employees;
    private final ServiceAccess access;

    // 通过构造器接收并保存所需的 Repository 或辅助组件，供员工培训余额查询与维护使用；依赖由 Spring 注入。
    // Receive and retain the repositories or helpers needed for employee training-balance queries and maintenance; Spring supplies these dependencies.
    public EmployeeTrainingBalanceServiceImpl(EmployeeTrainingBalanceRepository balances, EmployeeRepository employees, ServiceAccess access) {
        this.balances = balances;
        this.employees = employees;
        this.access = access;
    }

    // Staff 入口的员工或经理查询个人剩余额度；Admin 入口通过员工余额维护接口查询。
    // Staff-session employees and managers read their own balance; the Admin entrance uses employee balance maintenance endpoints.
    @Override
    public EmployeeTrainingBalance getMyBalance() { return getBalanceByEmployee(access.staff().getEmployeeId()); }
    // 查询指定员工的培训余额；仅本人、直属经理或管理员可查看。
    // Return an employee's training balance only to its owner, their direct manager or an admin.
    @Override
    public EmployeeTrainingBalance getBalanceByEmployee(Long employeeId) {
        ServiceChecks.id(employeeId, "Employee ID");
        Employee employee = ServiceChecks.found(employees.findById(employeeId), "Employee");
        access.view(employee);
        return ServiceChecks.found(balances.findById(employeeId), "Training balance");
    }
    // 管理员按员工当前职位分类的标准额度创建余额；锁定员工记录以防重复初始化，已有余额时拒绝操作。
    // Let an admin initialize a balance from the employee's current designation entitlement; lock the employee row to prevent duplicate initialization and reject an existing balance.
    @Override
    @Transactional
    public EmployeeTrainingBalance initializeBalance(Long employeeId) {
        access.admin(); ServiceChecks.id(employeeId, "Employee ID");
        Employee employee = ServiceChecks.found(employees.findForUpdate(employeeId), "Employee");
        if (balances.existsById(employeeId)) throw new IllegalStateException("Training balance already exists");
        Designation designation = employee.getDesignation();
        return balances.save(new EmployeeTrainingBalance(employee, designation.getAnnualEntitledBudget(),
                designation.getAnnualEntitledDays(), designation));
    }
    // 管理员锁定余额记录后，将剩余资金和天数替换为指定值；这是直接调整，不是增量扣款，也不创建年度分配记录。
    // Let an admin lock the balance and replace its remaining money and days with supplied values; this is an adjustment, not an incremental deduction or an annual allocation record.
    @Override
    @Transactional
    public EmployeeTrainingBalance updateBalance(Long employeeId, BigDecimal balance, BigDecimal days) {
        access.admin(); ServiceChecks.id(employeeId, "Employee ID");
        EmployeeTrainingBalance item = ServiceChecks.found(balances.findForUpdate(employeeId), "Training balance");
        item.updateBalance(balance, days);
        return balances.save(item);
    }

}
