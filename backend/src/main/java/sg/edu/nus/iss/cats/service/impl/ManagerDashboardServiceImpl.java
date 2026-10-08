package sg.edu.nus.iss.cats.service.impl;

import java.util.ArrayList;
import java.util.List;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import sg.edu.nus.iss.cats.entity.CourseApplication;
import sg.edu.nus.iss.cats.entity.CourseBatch;
import sg.edu.nus.iss.cats.entity.CourseFeeClaim;
import sg.edu.nus.iss.cats.entity.Employee;
import sg.edu.nus.iss.cats.enums.ApplicationStatus;
import sg.edu.nus.iss.cats.enums.ClaimStatus;
import sg.edu.nus.iss.cats.repository.CourseApplicationRepository;
import sg.edu.nus.iss.cats.repository.CourseFeeClaimRepository;
import sg.edu.nus.iss.cats.service.ManagerDashboardService;
import sg.edu.nus.iss.cats.service.calculation.TrainingDayCalculator;
import sg.edu.nus.iss.cats.service.model.ManagerDashboard;
import sg.edu.nus.iss.cats.service.support.ServiceAccess;

@Service
@Transactional(readOnly = true)
public class ManagerDashboardServiceImpl implements ManagerDashboardService {
    private final ServiceAccess access;
    private final CourseApplicationRepository applications;
    private final CourseFeeClaimRepository claims;
    private final TrainingDayCalculator calculator;

    // 注入权限、查询与日期计算依赖，首页读取不执行扣款、审批或余额初始化。
    // Inject access checks, readers and date calculation; dashboard reads never reserve funds, approve records or allocate balances.
    public ManagerDashboardServiceImpl(ServiceAccess access, CourseApplicationRepository applications,
            CourseFeeClaimRepository claims, TrainingDayCalculator calculator) {
        this.access = access;
        this.applications = applications;
        this.claims = claims;
        this.calculator = calculator;
    }

    // 只允许 Staff 入口的经理查看直属团队；排除本人，日历不包含已结束流程的申请。
    // Require a manager in the Staff entrance and limit results to direct reports, excluding self and terminal applications.
    @Override
    public ManagerDashboard getDashboard() {
        Employee manager = access.manager();
        List<ManagerDashboard.Training> training = new ArrayList<>();
        List<ApplicationStatus> statuses = List.of(ApplicationStatus.APPLIED, ApplicationStatus.UPDATED,
                ApplicationStatus.APPROVED);
        for (CourseApplication application : applications.findForManager(manager.getEmployeeId(), statuses)) {
            Employee employee = application.getTrainingBalance().getEmployee();
            if (!access.directManager(manager, employee)) continue;
            CourseBatch batch = application.getCourseBatch();
            training.add(new ManagerDashboard.Training(application.getApplicationId(), batch.getCourse().getCourseId(), employee.getEmployeeId(),
                    employee.getFullName(), batch.getCourse().getCourseName(), application.getApplicationStatus(),
                    batch.getStartDate(), calculator.endDate(batch), batch.getStartTime(), batch.getDuration()));
        }
        long pendingClaims = 0;
        for (CourseFeeClaim claim : claims.findForManager(manager.getEmployeeId(), ClaimStatus.SUBMITTED)) {
            Employee employee = claim.getCourseApplication().getTrainingBalance().getEmployee();
            if (access.directManager(manager, employee)) pendingClaims++;
        }
        return new ManagerDashboard(manager.getFullName(), pendingClaims, List.copyOf(training));
    }
}
