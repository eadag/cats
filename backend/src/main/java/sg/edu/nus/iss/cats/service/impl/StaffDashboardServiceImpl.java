package sg.edu.nus.iss.cats.service.impl;

import java.util.ArrayList;
import java.util.List;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import sg.edu.nus.iss.cats.entity.*;
import sg.edu.nus.iss.cats.repository.*;
import sg.edu.nus.iss.cats.service.StaffDashboardService;
import sg.edu.nus.iss.cats.service.model.StaffDashboard;
import sg.edu.nus.iss.cats.service.support.ServiceAccess;

@Service
@Transactional(readOnly = true)
public class StaffDashboardServiceImpl implements StaffDashboardService {
    private final ServiceAccess access;
    private final EmployeeTrainingBalanceRepository balances;
    private final CourseApplicationRepository applications;
    private final CourseFeeClaimRepository claims;

    // 注入个人数据查询所需依赖，首页不执行写入或额度初始化。
    // Inject personal-data readers; the home page never writes records or initializes allowance.
    public StaffDashboardServiceImpl(ServiceAccess access, EmployeeTrainingBalanceRepository balances,
            CourseApplicationRepository applications, CourseFeeClaimRepository claims) {
        this.access = access;
        this.balances = balances;
        this.applications = applications;
        this.claims = claims;
    }

    // 在事务内读取本人记录并转换为只读数据，停用课程也保留在个人历史中。
    // Map the owner's records inside the transaction, retaining inactive courses in personal history.
    @Override
    public StaffDashboard getMyDashboard() {
        Employee employee = access.staff();
        EmployeeTrainingBalance balance = balances.findById(employee.getEmployeeId()).orElse(null);
        StaffDashboard.Allowance allowance = null;
        if (balance != null) {
            Designation entitlement = balance.getBudgetDesignation();
            allowance = new StaffDashboard.Allowance(balance.getRemainingBalance(), balance.getRemainingDays(),
                entitlement.getAnnualEntitledBudget(), entitlement.getAnnualEntitledDays());
        }
        List<StaffDashboard.Training> training = new ArrayList<>();
        for (CourseApplication application : applications.findByTrainingBalance_EmployeeIdOrderBySubmittedAtDesc(employee.getEmployeeId())) {
            CourseBatch batch = application.getCourseBatch();
            training.add(new StaffDashboard.Training(application.getApplicationId(), batch.getCourse().getCourseId(), batch.getCourse().getCourseName(),
                application.getApplicationStatus(), batch.getStartDate(), batch.getStartTime(), batch.getDuration()));
        }
        List<StaffDashboard.Claim> reimbursement = new ArrayList<>();
        for (CourseFeeClaim claim : claims.findForEmployee(employee.getEmployeeId())) {
            reimbursement.add(new StaffDashboard.Claim(claim.getClaimId(), claim.getCourseApplication().getCourseBatch().getCourse().getCourseId(), claim.getCourseApplication().getCourseBatch().getCourse().getCourseName(),
                claim.getStatus(), claim.getClaimAmount(), claim.getReimbursedAt()));
        }
        return new StaffDashboard(employee.getFullName(), employee.getJobTitle(), employee.getDesignation().getDesignationName(),
            allowance, training, reimbursement);
    }
}
