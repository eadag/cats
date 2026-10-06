package sg.edu.nus.iss.cats.service.impl;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import sg.edu.nus.iss.cats.entity.*;
import sg.edu.nus.iss.cats.enums.*;
import sg.edu.nus.iss.cats.repository.*;
import sg.edu.nus.iss.cats.service.AdminHomeService;
import sg.edu.nus.iss.cats.service.model.AdminHome;
import sg.edu.nus.iss.cats.service.support.ServiceAccess;
import sg.edu.nus.iss.cats.service.support.TrainingTime;

@Service
@Transactional(readOnly = true)
public class AdminHomeServiceImpl implements AdminHomeService {
    private final ServiceAccess access;
    private final TrainingTime time;
    private final EmployeeRepository employees;
    private final EmployeeTrainingBalanceRepository balances;
    private final CourseRepository courses;
    private final CourseBatchRepository batches;
    private final CourseApplicationRepository applications;
    private final CourseFeeClaimRepository claims;
    private final PublicHolidayRepository holidays;

    // 注入读取依赖；查看首页不会初始化额度或更改申请、报销及批次状态。
    // Inject read dependencies; viewing Home never allocates balances or changes application, claim or batch states.
    public AdminHomeServiceImpl(ServiceAccess access, TrainingTime time, EmployeeRepository employees,
            EmployeeTrainingBalanceRepository balances, CourseRepository courses, CourseBatchRepository batches,
            CourseApplicationRepository applications, CourseFeeClaimRepository claims, PublicHolidayRepository holidays) {
        this.access = access; this.time = time; this.employees = employees; this.balances = balances;
        this.courses = courses; this.batches = batches; this.applications = applications;
        this.claims = claims; this.holidays = holidays;
    }

    // 先验证 Admin 入口，再在同一只读事务中汇总全部员工数据。
    // Verify the Admin entrance before aggregating organisation-wide data in one read-only transaction.
    @Override
    public AdminHome getHome() {
        Employee actor = access.admin();
        LocalDateTime now = time.now(); LocalDate today = now.toLocalDate();
        List<Employee> allEmployees = employees.findAll();
        Set<Long> allocated = new HashSet<>();
        BigDecimal remaining = BigDecimal.ZERO, reference = BigDecimal.ZERO;
        for (EmployeeTrainingBalance balance : balances.findAll()) {
            allocated.add(balance.getEmployeeId());
            remaining = remaining.add(balance.getRemainingBalance());
            reference = reference.add(balance.getBudgetDesignation().getAnnualEntitledBudget());
        }
        long missingManager = 0, missingBalance = 0, activeCourses = 0, openBatches = 0, startingSoon = 0;
        long pending = 0, awaitingPayment = 0;
        for (Employee employee : allEmployees) {
            // 仅对具有个人培训资格的员工提醒；纯管理账号无需培训余额。
            // Alert only for employees eligible for personal training; admin-only accounts need no training balance.
            if (employee.getIsActive() && (access.hasRole(employee, "STAFF") || access.hasRole(employee, "MANAGER"))) {
                if (employee.getReportingManager() == null) missingManager++;
                if (!allocated.contains(employee.getEmployeeId())) missingBalance++;
            }
        }
        for (Course course : courses.findAll()) if (Boolean.TRUE.equals(course.getIsActive())) activeCourses++;
        List<AdminHome.Activity> activity = new ArrayList<>();
        for (CourseBatch batch : batches.findAll()) {
            boolean future = batch.getStartDate().atTime(batch.getStartTime()).isAfter(now);
            boolean activeCourse = Boolean.TRUE.equals(batch.getCourse().getIsActive());
            if (batch.getBatchStatus() == CourseBatchStatus.OPEN && future && activeCourse) openBatches++;
            if (batch.getBatchStatus() != CourseBatchStatus.CANCELLED && future && activeCourse
                    && batch.getStartDate().isBefore(today.plusDays(7))) startingSoon++;
            add(activity, "batch-" + batch.getBatchId(), batch.getCreateAt(), "BATCH",
                "Batch added for " + batch.getCourse().getCourseName() + " (starts " + batch.getStartDate() + ").");
        }
        for (CourseApplication application : applications.findAll()) {
            if (application.isPendingReview()) pending++;
            applicationActivity(activity, application);
        }
        for (CourseFeeClaim claim : claims.findAll()) {
            if (claim.getStatus() == ClaimStatus.APPROVED) awaitingPayment++;
            claimActivity(activity, claim);
        }
        LocalDate nextYear = LocalDate.of(today.getYear() + 1, 1, 1);
        boolean nextYearMissing = true;
        for (PublicHoliday holiday : holidays.findAll()) {
            LocalDate end = holiday.getHolidayStartDate().plusDays(holiday.getHolidayDuration() - 1L);
            if (holiday.getHolidayStartDate().isBefore(nextYear.plusYears(1)) && !end.isBefore(nextYear)) nextYearMissing = false;
        }
        activity.sort(new Comparator<AdminHome.Activity>() {
            // 最新事件排在前面，同一时间用固定键排序以保持翻页稳定。
            // Put newer events first, using a stable key for ties so pagination remains predictable.
            @Override public int compare(AdminHome.Activity first, AdminHome.Activity second) {
                int compared = second.occurredAt().compareTo(first.occurredAt());
                return compared != 0 ? compared : first.key().compareTo(second.key());
            }
        });
        return new AdminHome(actor.getFullName(), today,
            new AdminHome.Summary(allEmployees.size(), activeCourses, openBatches, pending, awaitingPayment),
            new AdminHome.Budget(remaining, reference, allocated.size()),
            new AdminHome.Alerts(missingManager, missingBalance, nextYearMissing, startingSoon), List.copyOf(activity));
    }

    // 只描述有对应时间戳的申请事件，不把 updatedAt 推测成未记录的人员修改日志。
    // Describe timestamped application events only; never infer unrecorded staff edits from updatedAt.
    private void applicationActivity(List<AdminHome.Activity> result, CourseApplication item) {
        String key = "application-" + item.getApplicationId();
        String owner = item.getTrainingBalance().getEmployee().getFullName();
        String course = item.getCourseBatch().getCourse().getCourseName();
        add(result, key + "-submitted", item.getSubmittedAt(), "APPLICATION", owner + " submitted an application for " + course + ".");
        ApplicationStatus status = item.getApplicationStatus();
        if (item.getReviewedBy() != null && item.getReviewAt() != null) {
            if (status == ApplicationStatus.REJECTED) {
                add(result, key + "-reviewed", item.getReviewAt(), "REJECTED", item.getReviewedBy().getFullName() + " rejected " + owner + "'s application for " + course + ".");
            } else if (status == ApplicationStatus.APPROVED || status == ApplicationStatus.COMPLETED || status == ApplicationStatus.CANCELLED) {
                add(result, key + "-reviewed", item.getReviewAt(), "APPROVED", item.getReviewedBy().getFullName() + " approved " + owner + "'s application for " + course + ".");
            }
        }
        if (status == ApplicationStatus.COMPLETED)
            add(result, key + "-completed", item.getCompletedAt(), "COMPLETED", owner + " completed " + course + ".");
    }

    // 报销金额可能被编辑，提交事件不冒充保存了原始金额；付款事件只在已付款状态显示。
    // Claim amounts can change, so submission events do not invent original amounts; payment events require reimbursed status.
    private void claimActivity(List<AdminHome.Activity> result, CourseFeeClaim item) {
        String key = "claim-" + item.getClaimId();
        String owner = item.getCourseApplication().getTrainingBalance().getEmployee().getFullName();
        String course = item.getCourseApplication().getCourseBatch().getCourse().getCourseName();
        add(result, key + "-submitted", item.getSubmittedAt(), "CLAIM", owner + " submitted a claim for " + course + ".");
        ClaimStatus status = item.getStatus();
        if (item.getReviewedBy() != null && item.getReviewedAt() != null) {
            if (status == ClaimStatus.REJECTED) {
                add(result, key + "-reviewed", item.getReviewedAt(), "REJECTED", item.getReviewedBy().getFullName() + " rejected " + owner + "'s claim for " + course + ".");
            } else if (status == ClaimStatus.APPROVED || status == ClaimStatus.REIMBURSED) {
                add(result, key + "-reviewed", item.getReviewedAt(), "APPROVED", item.getReviewedBy().getFullName() + " approved " + owner + "'s claim for " + course + ".");
            }
        }
        if (status == ClaimStatus.REIMBURSED)
            add(result, key + "-paid", item.getReimbursedAt(), "PAYMENT", owner + "'s claim for " + course + " was reimbursed.");
    }

    // 没有事件时间则不显示，避免用当前时间生成虚假动态。
    // Omit events without timestamps rather than inventing activity at the current time.
    private void add(List<AdminHome.Activity> result, String key, LocalDateTime at, String kind, String description) {
        if (at != null) result.add(new AdminHome.Activity(key, at, kind, description));
    }
}
