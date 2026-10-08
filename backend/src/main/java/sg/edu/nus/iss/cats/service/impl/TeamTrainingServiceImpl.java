package sg.edu.nus.iss.cats.service.impl;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import sg.edu.nus.iss.cats.entity.Course;
import sg.edu.nus.iss.cats.entity.CourseApplication;
import sg.edu.nus.iss.cats.entity.CourseBatch;
import sg.edu.nus.iss.cats.entity.CourseFeeClaim;
import sg.edu.nus.iss.cats.entity.Employee;
import sg.edu.nus.iss.cats.entity.EmployeeTrainingBalance;
import sg.edu.nus.iss.cats.enums.ApplicationStatus;
import sg.edu.nus.iss.cats.enums.ClaimStatus;
import sg.edu.nus.iss.cats.repository.CourseApplicationRepository;
import sg.edu.nus.iss.cats.repository.CourseFeeClaimRepository;
import sg.edu.nus.iss.cats.repository.EmployeeRepository;
import sg.edu.nus.iss.cats.repository.EmployeeTrainingBalanceRepository;
import sg.edu.nus.iss.cats.service.TeamTrainingService;
import sg.edu.nus.iss.cats.service.calculation.TrainingDayCalculator;
import sg.edu.nus.iss.cats.service.model.TeamTraining;
import sg.edu.nus.iss.cats.service.support.ServiceAccess;
import sg.edu.nus.iss.cats.service.support.ServiceChecks;
import sg.edu.nus.iss.cats.service.support.TrainingTime;

@Service
@Transactional(readOnly = true)
public class TeamTrainingServiceImpl implements TeamTrainingService {
    private final ServiceAccess access;
    private final TrainingTime time;
    private final EmployeeRepository employees;
    private final EmployeeTrainingBalanceRepository balances;
    private final CourseApplicationRepository applications;
    private final CourseFeeClaimRepository claims;
    private final TrainingDayCalculator calculator;

    // 只注入读取及日期计算依赖；访问页面不会初始化余额或修改申请状态。
    // Inject readers and date calculation only; page visits never allocate balances or change application states.
    public TeamTrainingServiceImpl(ServiceAccess access, TrainingTime time, EmployeeRepository employees,
            EmployeeTrainingBalanceRepository balances, CourseApplicationRepository applications,
            CourseFeeClaimRepository claims, TrainingDayCalculator calculator) {
        this.access = access; this.time = time; this.employees = employees; this.balances = balances;
        this.applications = applications; this.claims = claims; this.calculator = calculator;
    }

    // 从直属员工出发构建列表，不以课程或报销为起点，以免漏掉没有记录的员工。
    // Start from direct reports rather than courses or claims so employees without records remain visible.
    @Override
    public TeamTraining getTeam() {
        Employee manager = access.manager();
        int year = time.today().getYear();
        List<Employee> team = employees.findByReportingManager_EmployeeId(manager.getEmployeeId());
        List<Long> ids = new ArrayList<>();
        for (Employee member : team) if (!member.getEmployeeId().equals(manager.getEmployeeId())) ids.add(member.getEmployeeId());
        Map<Long, EmployeeTrainingBalance> allocation = new HashMap<>();
        if (!ids.isEmpty()) {
            for (EmployeeTrainingBalance balance : balances.findAllById(ids)) allocation.put(balance.getEmployeeId(), balance);
        }
        Map<Long, BigDecimal> paid = new HashMap<>();
        for (CourseFeeClaim claim : claims.findForManager(manager.getEmployeeId(), ClaimStatus.REIMBURSED)) {
            if (paidInYear(claim, year)) {
                Long employeeId = claim.getCourseApplication().getTrainingBalance().getEmployeeId();
                paid.put(employeeId, paid.getOrDefault(employeeId, BigDecimal.ZERO).add(claim.getClaimAmount()));
            }
        }
        List<TeamTraining.Member> members = new ArrayList<>();
        for (Employee employee : team) {
            if (!employee.getEmployeeId().equals(manager.getEmployeeId()))
                members.add(member(employee, allocation.get(employee.getEmployeeId()), paid.getOrDefault(employee.getEmployeeId(), BigDecimal.ZERO)));
        }
        return new TeamTraining(year, members);
    }

    // 详情必须属于当前经理的直属员工；即使课程已停用，仍可读取其原有培训详情。
    // Details must belong to a current direct report; existing training details remain readable after course deactivation.
    @Override
    public TeamTraining.Detail getEmployeeTraining(Long employeeId) {
        Employee manager = access.manager();
        ServiceChecks.id(employeeId, "Employee ID");
        Employee employee = ServiceChecks.found(employees.findById(employeeId), "Employee");
        if (!access.directManager(manager, employee)) throw new SecurityException("Only direct reports are available in Team Training");
        int year = time.today().getYear();
        BigDecimal paid = BigDecimal.ZERO;
        for (CourseFeeClaim claim : claims.findForEmployee(employeeId)) {
            if (paidInYear(claim, year)) paid = paid.add(claim.getClaimAmount());
        }
        List<TeamTraining.Training> records = new ArrayList<>();
        for (CourseApplication application : applications.findByTrainingBalance_EmployeeIdOrderBySubmittedAtDesc(employeeId)) {
            ApplicationStatus status = application.getApplicationStatus();
            if (status != ApplicationStatus.APPROVED && status != ApplicationStatus.COMPLETED) continue;
            CourseBatch batch = application.getCourseBatch(); Course course = batch.getCourse();
            records.add(new TeamTraining.Training(application.getApplicationId(), course.getCourseId(), course.getCourseName(),
                course.getCourseDomain().getDomainName().name(), course.getCourseCategory().getCategoryName().name(),
                course.getTrainingProvider().getProviderName(), batch.getStartDate(), calculator.endDate(batch), batch.getStartTime(),
                calculator.trainingDays(batch), batch.getCourseFee(), status, application.getJustification(), application.getDissemination(),
                status == ApplicationStatus.COMPLETED ? application.getExperienceComment() : null,
                status == ApplicationStatus.COMPLETED ? application.getCompletedAt() : null));
        }
        return new TeamTraining.Detail(year, member(employee, balances.findById(employeeId).orElse(null), paid), records);
    }

    // 已支付金额按实际支付日期的年份统计，待审批、已批准未支付和其他年份均不累计。
    // Count paid reimbursements by payment year, excluding pending/unpaid claims and payments in other years.
    private boolean paidInYear(CourseFeeClaim claim, int year) {
        return claim.getStatus() == ClaimStatus.REIMBURSED && claim.getReimbursedAt() != null
            && claim.getReimbursedAt().getYear() == year;
    }

    // 当前职位分类用于显示，当前剩余额度直接读取余额记录，不重新计算或扣减。
    // Display the current designation and read current remaining allowance directly without recalculating or deducting it.
    private TeamTraining.Member member(Employee employee, EmployeeTrainingBalance balance, BigDecimal paid) {
        return new TeamTraining.Member(employee.getEmployeeId(), employee.getFullName(), employee.getDesignation().getDesignationName(),
            balance == null ? null : balance.getRemainingBalance(), balance == null ? null : balance.getRemainingDays(), paid);
    }
}
