package sg.edu.nus.iss.cats.service.impl;

import sg.edu.nus.iss.cats.service.model.PersonalApplicationRecord;
import sg.edu.nus.iss.cats.service.model.TeamApplicationRecord;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import jakarta.persistence.OptimisticLockException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;
import sg.edu.nus.iss.cats.entity.*;
import sg.edu.nus.iss.cats.enums.ApplicationStatus;
import sg.edu.nus.iss.cats.repository.*;
import sg.edu.nus.iss.cats.service.CourseApplicationService;
import sg.edu.nus.iss.cats.service.calculation.TrainingDayCalculator;
import sg.edu.nus.iss.cats.service.support.*;
import sg.edu.nus.iss.cats.service.validation.CourseApplicationValidator;

@Service
@Transactional(readOnly = true)
public class CourseApplicationServiceImpl implements CourseApplicationService {
    private final CourseApplicationRepository applications;
    private final CourseBatchRepository batches;
    private final EmployeeRepository employees;
    private final ServiceAccess access;
    private final TrainingReservations reservations;
    private final CourseApplicationValidator validator;
    private final TrainingDayCalculator calculator;

    // 通过构造器接收并保存所需的 Repository 或辅助组件，供课程申请、审批和完成流程使用；依赖由 Spring 注入。
    // Receive and retain the repositories or helpers needed for application, review and completion workflows; Spring supplies these dependencies.
    public CourseApplicationServiceImpl(CourseApplicationRepository applications, CourseBatchRepository batches,
            EmployeeRepository employees, ServiceAccess access, TrainingReservations reservations,
            CourseApplicationValidator validator, TrainingDayCalculator calculator) {
        this.applications = applications;
        this.batches = batches;
        this.employees = employees;
        this.access = access;
        this.reservations = reservations;
        this.validator = validator;
        this.calculator = calculator;
    }

    // 员工身份来自会话；管理员也只能读取自己的累计奖励。
    // Obtain identity from the session; even Admin can read only their own total here.
    @Override
    public long getMyEarnedLightning() {
        return applications.sumEarnedLightning(access.current().getEmployeeId());
    }

    // 管理员只读查询全部申请，包含历史状态；不更改员工或审批记录。
    // Let an admin read all applications, including historical states, without changing employee or review records.
    @Override
    public List<CourseApplication> getAllApplications() {
        access.admin();
        return applications.findAll(org.springframework.data.domain.Sort.by(
                org.springframework.data.domain.Sort.Direction.DESC, "submittedAt", "applicationId"));
    }

    // 查询当前员工或经理自己的全部课程申请，按提交时间倒序返回。
    // Return all personal course applications for the current staff member or manager, newest first.
    @Override
    public List<CourseApplication> getMyApplications() {
        return applications.findByTrainingBalance_EmployeeIdOrderBySubmittedAtDesc(access.staff().getEmployeeId());
    }

    // 在只读事务内整理关联名称和实际培训天数，Web 层不触发延迟加载。
    // Map related names and actual training days inside a read-only transaction, avoiding lazy loading in the web layer.
    @Override
    public List<PersonalApplicationRecord> getMyApplicationRecords() {
        List<PersonalApplicationRecord> records = new ArrayList<>();
        for (CourseApplication application : getMyApplications()) {
            CourseBatch batch = application.getCourseBatch();
            Course course = batch.getCourse();
            records.add(new PersonalApplicationRecord(application.getApplicationId(), course.getCourseId(), course.getCourseName(),
                course.getCourseDomain().getDomainName().name(), course.getCourseCategory().getCategoryName().name(),
                course.getTrainingProvider().getProviderName(), batch.getStartDate(), batch.getStartTime(),
                calculator.trainingDays(batch), batch.getCourseFee(), batch.getBatchSize(), applications.countOccupiedSeats(batch.getBatchId()), application.getApplicationStatus(),
                application.getJustification(), application.getDissemination(), application.getReviewComment(),
                application.getExperienceComment(), application.getSatisfactionRating(), application.getSubmittedAt(), application.getCompletedAt(), application.getVersion(),
                application.isPendingReview() && validator.isBeforeStart(batch),
                (application.isPendingReview() || application.getApplicationStatus() == ApplicationStatus.APPROVED) && validator.isBeforeStart(batch),
                application.getApplicationStatus() == ApplicationStatus.APPROVED && validator.isCompletedPeriod(batch)));
        }
        return records;
    }

    // 按课程开始年份筛选自己的申请历史，保留所有状态的记录。
    // Return personal application history for the course start year, including every status.
    @Override
    public List<CourseApplication> getMyCourseHistory(int year) {
        return inYear(getMyApplications(), year);
    }

    // 查询一条申请；只有申请人本人、直属经理或管理员可以查看。
    // Find one application; access is limited to its owner, their direct manager or an admin.
    @Override
    public CourseApplication getApplicationById(Long applicationId) {
        CourseApplication application = find(applicationId);
        access.view(application.getTrainingBalance().getEmployee());
        return application;
    }

    // 查询指定员工在某个课程开始年份的全部申请历史，并检查查看权限。
    // Return an employee's application history for a course start year after checking viewing permission.
    @Override
    public List<CourseApplication> getEmployeeCourseHistory(Long employeeId, int year) {
        ServiceChecks.id(employeeId, "Employee ID");
        Employee employee = ServiceChecks.found(employees.findById(employeeId), "Employee");
        access.view(employee);
        return inYear(applications.findByTrainingBalance_EmployeeIdOrderBySubmittedAtDesc(employeeId), year);
    }

    // 查询当前经理直属员工的申请，并按员工 ID 分组；status 为 null 时包含全部状态。
    // Return direct reports' applications grouped by employee ID; a null status includes all statuses.
    @Override
    public Map<Long, List<CourseApplication>> getTeamApplications(ApplicationStatus status) {
        Employee manager = access.manager();
        List<ApplicationStatus> statuses = Arrays.asList(ApplicationStatus.values());
        if (status != null) statuses = List.of(status);
        Map<Long, List<CourseApplication>> result = new LinkedHashMap<>();
        for (CourseApplication application : applications.findForManager(manager.getEmployeeId(), statuses)) {
            Long employeeId = application.getTrainingBalance().getEmployeeId();
            if (!result.containsKey(employeeId)) result.put(employeeId, new ArrayList<>());
            result.get(employeeId).add(application);
        }
        return result;
    }

    // 在只读事务中整理直属团队详情，课程停用后仍保留审批记录的可读性。
    // Map direct-team details inside a read-only transaction, keeping review records readable after course deactivation.
    @Override
    public List<TeamApplicationRecord> getTeamApplicationRecords() {
        Employee manager = access.manager();
        List<TeamApplicationRecord> records = new ArrayList<>();
        for (CourseApplication application : applications.findForManager(manager.getEmployeeId(), Arrays.asList(ApplicationStatus.values()))) {
            Employee owner = application.getTrainingBalance().getEmployee();
            if (owner.getEmployeeId().equals(manager.getEmployeeId())) continue;
            CourseBatch batch = application.getCourseBatch();
            Course course = batch.getCourse();
            Employee reviewer = application.getReviewedBy();
            ApplicationStatus decision = originalDecision(application);
            records.add(new TeamApplicationRecord(application.getApplicationId(), course.getCourseId(), owner.getEmployeeId(), owner.getFullName(), course.getCourseName(),
                course.getCourseDomain().getDomainName().name(), course.getCourseCategory().getCategoryName().name(),
                course.getTrainingProvider().getProviderName(), batch.getStartDate(), calculator.endDate(batch), batch.getStartTime(),
                calculator.trainingDays(batch), batch.getCourseFee(), application.getApplicationStatus(),
                application.getJustification(), application.getDissemination(), application.getSubmittedAt(), application.getReviewAt(),
                reviewer == null ? null : reviewer.getFullName(), application.getReviewComment(), decision, application.getVersion(),
                application.isPendingReview() && validator.isBeforeStart(batch)));
        }
        return records;
    }

    // 现有流程仅允许批准后完成或取消；只有真实审批人和审批时间齐全时才推导原决定。
    // The current workflow permits completion or cancellation after approval; infer an original decision only with a reviewer and review time.
    private ApplicationStatus originalDecision(CourseApplication application) {
        if (application.getReviewedBy() == null || application.getReviewAt() == null) return null;
        ApplicationStatus status = application.getApplicationStatus();
        if (status == ApplicationStatus.REJECTED) return ApplicationStatus.REJECTED;
        if (status == ApplicationStatus.APPROVED || status == ApplicationStatus.COMPLETED || status == ApplicationStatus.CANCELLED)
            return ApplicationStatus.APPROVED;
        return null;
    }

    // 供直属经理查看与目标申请日期重叠的其他已批准团队申请，不包含目标申请本身。
    // Let the direct manager view other approved team applications whose dates overlap the target application.
    @Override
    public List<CourseApplication> getApprovedTeamApplicationsOverlapping(Long applicationId) {
        Employee manager = access.manager();
        CourseApplication target = find(applicationId);
        access.review(manager, target.getTrainingBalance().getEmployee());
        List<CourseApplication> result = new ArrayList<>();
        for (CourseApplication other : applications.findForManager(manager.getEmployeeId(), List.of(ApplicationStatus.APPROVED))) {
            if (!other.getApplicationId().equals(applicationId) && calculator.overlaps(target.getCourseBatch(), other.getCourseBatch()))
                result.add(other);
        }
        return result;
    }

    // 交接内容可不填；实体在预占额度之前校验其长度并统一空白值。
    // Work coverage is optional; the entity validates and normalizes it before allowance is reserved.
    // 员工或经理提交申请；检查批次、日期、撞课和额度，在同一事务中预占资金与天数并保存为 APPLIED。
    // Submit a staff member's or manager's application; validate availability, dates, overlaps and allowance, then reserve money and days and save APPLIED in one transaction.
    @Override
    // 等待批次锁后读取最新已提交人数，避免旧事务快照遗漏刚成功的申请。
    // Read the latest committed count after acquiring the batch lock, avoiding a stale transaction snapshot.
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public CourseApplication submitApplication(Long batchId, String justification, String dissemination) {
        Employee employee = access.staff();
        ServiceChecks.id(batchId, "Batch ID");
        String checkedJustification = ServiceChecks.text(justification, "Justification", 255);
        CourseBatch batch = ServiceChecks.found(batches.findForUpdate(batchId), "Course batch");
        // 持有批次写锁后统计名额；达到上限即拒绝，且尚未扣减员工额度。
        // Count seats under the batch write lock; reject a full batch before reserving any allowance.
        if (applications.countOccupiedSeats(batchId) >= batch.getBatchSize())
            throw new IllegalStateException("This course batch is full. Please choose another batch.");
        EmployeeTrainingBalance balance = reservations.lockBalance(employee.getEmployeeId());
        List<CourseApplication> existing = applications.findActiveForUpdate(employee.getEmployeeId(),
                List.of(ApplicationStatus.APPLIED, ApplicationStatus.UPDATED, ApplicationStatus.APPROVED));
        validator.validateSubmission(batch, balance, existing);
        // 经理也可提交个人申请；当前不实现顶层经理特殊审批，也不允许自审。
        // Managers may submit personal requests. No top-level-manager exception or self-approval is implemented.
        CourseApplication application = new CourseApplication(checkedJustification, dissemination, balance, batch);
        reservations.reserve(balance, batch);
        return applications.saveAndFlush(application);
    }

    // 申请人修改开课前待审批申请的理由和交接内容并转为 UPDATED；expectedVersion 必须与当前记录版本一致，不重复预占额度。
    // Let the owner edit justification and work coverage on a pending request before the course starts and mark it UPDATED; expectedVersion must match the stored version, and no further allowance is reserved.
    @Override
    @Transactional(isolation = Isolation.SERIALIZABLE)
    public CourseApplication updateApplication(Long applicationId, String justification, String dissemination, Integer expectedVersion) {
        CourseApplication application = lock(applicationId, expectedVersion);
        access.owner(access.staff(), application.getTrainingBalance().getEmployee());
        validator.requireBeforeStart(application.getCourseBatch());
        application.updateDetails(ServiceChecks.text(justification, "Justification", 255), dissemination);
        return applications.saveAndFlush(application);
    }

    // 直属经理在开课前批准待审批申请，并记录意见；检查 expectedVersion、防止自审，额度已在提交时预占，不再次扣减。
    // Let the direct manager approve a pending request before the course starts and record a comment; check expectedVersion, forbid self-review and do not deduct the reserved allowance again.
    @Override
    @Transactional(isolation = Isolation.SERIALIZABLE)
    public CourseApplication approveApplication(Long applicationId, String comment, Integer expectedVersion) {
        Employee manager = access.manager();
        CourseApplication application = lock(applicationId, expectedVersion);
        access.review(manager, application.getTrainingBalance().getEmployee());
        validator.requireBeforeStart(application.getCourseBatch());
        application.approve(manager, ServiceChecks.text(comment, "Review comment", 255));
        // 提交申请时已预占资金和天数，审批通过时不能再次扣减。
        // Submission already reserved the money and days; approval must not deduct them again.
        return applications.saveAndFlush(application);
    }

    // 直属经理填写原因拒绝待审批申请；校验 expectedVersion，并在同一事务中返还原资金和天数，失败时一起回滚。
    // Let the direct manager reject a pending request with a reason; check expectedVersion and restore its original money and days in the same transaction, rolling back together on failure.
    @Override
    @Transactional(isolation = Isolation.SERIALIZABLE)
    public CourseApplication rejectApplication(Long applicationId, String reason, Integer expectedVersion) {
        Employee manager = access.manager();
        CourseApplication application = lock(applicationId, expectedVersion);
        access.review(manager, application.getTrainingBalance().getEmployee());
        application.reject(manager, ServiceChecks.text(reason, "Rejection reason", 255));
        reservations.release(application);
        return applications.saveAndFlush(application);
    }

    // 申请人在开课前撤回待审批申请；校验 expectedVersion，标记为 DELETED 并返还额度，保留数据库记录。
    // Let the owner withdraw a pending request before the course starts; check expectedVersion, mark it DELETED and restore allowance while retaining the database record.
    @Override
    @Transactional(isolation = Isolation.SERIALIZABLE)
    public CourseApplication withdrawApplication(Long applicationId, Integer expectedVersion) {
        CourseApplication application = lock(applicationId, expectedVersion);
        access.owner(access.staff(), application.getTrainingBalance().getEmployee());
        validator.requireBeforeStart(application.getCourseBatch());
        application.withdraw();
        reservations.release(application);
        return applications.saveAndFlush(application);
    }

    // 申请人在开课前取消待审批或已批准的申请；校验 expectedVersion，转为 CANCELLED 并返还原额度，重复取消会失败。
    // Let the owner cancel a pending or approved request before the course starts; check expectedVersion, mark it CANCELLED and restore the original allowance, rejecting repeated cancellation.
    @Override
    @Transactional(isolation = Isolation.SERIALIZABLE)
    public CourseApplication cancelApplication(Long applicationId, Integer expectedVersion) {
        CourseApplication application = lock(applicationId, expectedVersion);
        access.owner(access.staff(), application.getTrainingBalance().getEmployee());
        validator.requireBeforeStart(application.getCourseBatch());
        application.cancel();
        reservations.release(application);
        return applications.saveAndFlush(application);
    }

    // 课程最后一天结束后，申请人填写培训心得并完成已批准的申请；校验 expectedVersion，不返还已使用额度。
    // After the final course date, let the owner complete an approved application with feedback; check expectedVersion and retain the consumed allowance.
    @Override
    @Transactional(isolation = Isolation.SERIALIZABLE)
    public CourseApplication completeApplication(Long applicationId, String experience, Integer satisfactionRating, Integer expectedVersion) {
        CourseApplication application = lock(applicationId, expectedVersion);
        access.owner(access.staff(), application.getTrainingBalance().getEmployee());
        validator.requireCompletedPeriod(application.getCourseBatch());
        application.complete(ServiceChecks.text(experience, "Training experience", 255), satisfactionRating);
        return applications.saveAndFlush(application);
    }

    // 检查申请 ID 合法后查询申请；不存在时抛出异常，本方法本身不处理查看权限。
    // Validate the application ID and load the record or fail if missing; viewing permission is handled by the calling method.
    private CourseApplication find(Long id) {
        ServiceChecks.id(id, "Application ID");
        return ServiceChecks.found(applications.findById(id), "Course application");
    }

    // 锁定申请记录并比较 expectedVersion；版本不一致时提示重新加载，防止旧页面覆盖新修改。
    // Lock the application and compare expectedVersion, rejecting stale input so an old page cannot overwrite newer changes.
    private CourseApplication lock(Long id, Integer expectedVersion) {
        ServiceChecks.id(id, "Application ID");
        if (expectedVersion == null || expectedVersion < 0) throw new IllegalArgumentException("The displayed application version is required");
        CourseApplication application = ServiceChecks.found(applications.findForUpdate(id), "Course application");
        if (!expectedVersion.equals(application.getVersion()))
            throw new OptimisticLockException("The application has changed; reload it before trying again");
        return application;
    }

    // 按课程开始年份筛选传入的申请列表；检查年份范围，保留符合年份的所有申请状态。
    // Filter the supplied applications by course start year after validating the year range, retaining all statuses for that year.
    private List<CourseApplication> inYear(List<CourseApplication> source, int year) {
        if (year < 1 || year > 9999) throw new IllegalArgumentException("A valid year is required");
        List<CourseApplication> result = new ArrayList<>();
        for (CourseApplication application : source) {
            if (application.getCourseBatch().getStartDate().getYear() == year) result.add(application);
        }
        return result;
    }
}
