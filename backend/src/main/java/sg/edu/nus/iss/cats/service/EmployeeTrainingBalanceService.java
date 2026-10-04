package sg.edu.nus.iss.cats.service;

import java.util.List;
import java.util.Set;
import java.math.BigDecimal;
import java.time.*;
import sg.edu.nus.iss.cats.entity.*;
import sg.edu.nus.iss.cats.service.model.*;

public interface EmployeeTrainingBalanceService {
    // 查询当前登录员工自己的剩余培训资金和天数；没有余额记录时抛出异常。
    // Return the authenticated employee's remaining training money and days, failing if no balance record exists.
    EmployeeTrainingBalance getMyBalance();
    // 查询指定员工的培训余额；仅本人、直属经理或管理员可查看。
    // Return an employee's training balance only to its owner, their direct manager or an admin.
    EmployeeTrainingBalance getBalanceByEmployee(Long employeeId);
    // 管理员按员工当前职位分类的标准额度创建余额；锁定员工记录以防重复初始化，已有余额时拒绝操作。
    // Let an admin initialize a balance from the employee's current designation entitlement; lock the employee row to prevent duplicate initialization and reject an existing balance.
    EmployeeTrainingBalance initializeBalance(Long employeeId);

    // 管理员锁定余额记录后，将剩余资金和天数替换为指定值；这是直接调整，不是增量扣款，也不创建年度分配记录。
    // Let an admin lock the balance and replace its remaining money and days with supplied values; this is an adjustment, not an incremental deduction or an annual allocation record.
    EmployeeTrainingBalance updateBalance(Long employeeId, BigDecimal balance, BigDecimal days);
}
