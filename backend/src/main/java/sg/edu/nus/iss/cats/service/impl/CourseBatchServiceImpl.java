package sg.edu.nus.iss.cats.service.impl;

import java.math.BigDecimal;
import sg.edu.nus.iss.cats.service.calculation.TrainingDayCalculator;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.ArrayList;
import java.util.List;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;
import sg.edu.nus.iss.cats.entity.*;
import sg.edu.nus.iss.cats.enums.*;
import sg.edu.nus.iss.cats.repository.*;
import sg.edu.nus.iss.cats.service.CourseBatchService;
import sg.edu.nus.iss.cats.service.support.*;
import sg.edu.nus.iss.cats.service.validation.CourseApplicationValidator;

@Service
@Transactional(readOnly = true)
public class CourseBatchServiceImpl implements CourseBatchService {
    private final CourseBatchRepository batches;
    private final CourseRepository courses;
    private final CourseApplicationRepository applications;
    private final ServiceAccess access;
    private final CourseApplicationValidator validator;
    private final TrainingReservations reservations;
    private final TrainingTime time;
    private final TrainingDayCalculator calculator;

    // 通过构造器接收并保存所需的 Repository 或辅助组件，供课程批次维护及关联申请取消使用；依赖由 Spring 注入。
    // Receive and retain the repositories or helpers needed for batch maintenance and associated application cancellation; Spring supplies these dependencies.
    public CourseBatchServiceImpl(CourseBatchRepository batches, CourseRepository courses,
            CourseApplicationRepository applications, ServiceAccess access, CourseApplicationValidator validator,
            TrainingReservations reservations, TrainingTime time, TrainingDayCalculator calculator) {
        this.batches = batches;
        this.courses = courses;
        this.applications = applications;
        this.access = access;
        this.validator = validator;
        this.reservations = reservations;
        this.time = time;
        this.calculator = calculator;
    }

    // 在服务事务中读取批次并计算天数，避免 Web 层触发延迟加载或重复编写日期规则。
    // Read and calculate within the service transaction, avoiding lazy loading or duplicated date rules in the web layer.
    @Override
    public BigDecimal getTrainingDays(Long batchId) {
        return calculator.trainingDays(getCourseBatchById(batchId));
    }

    // 复用批次访问检查和现有名额统计，保持显示与报名限制一致。
    // Reuse batch access checks and seat counting so displayed occupancy matches admission rules.
    @Override
    public long getEnrolledCount(Long batchId) {
        getCourseBatchById(batchId);
        return applications.countOccupiedSeats(batchId);
    }

    // 登录后查询批次详情；所属课程已停用时，仅管理员可通过此方法查看。
    // Return batch details to an authenticated user; only admins may use this method for an inactive parent course.
    @Override
    public CourseBatch getCourseBatchById(Long batchId) {
        access.current();
        ServiceChecks.id(batchId, "Batch ID");
        CourseBatch batch = ServiceChecks.found(batches.findById(batchId), "Course batch");
        if (!Boolean.TRUE.equals(batch.getCourse().getIsActive()) && !access.isAdminSession())
            throw new SecurityException("Inactive course batches are only available to admins");
        return batch;
    }

    // 管理员查询指定课程的全部批次，按开始日期和时间排序。
    // Let an admin list every batch of a course, ordered by start date and time.
    @Override
    public List<CourseBatch> getBatchByCourse(Long courseId) {
        access.admin(); findCourse(courseId);
        return batches.findByCourse_CourseIdOrderByStartDateAscStartTimeAsc(courseId);
    }

    // 查询当年未来开始的 OPEN 批次；课程、课程领域或机构停用时返回空列表。
    // List future OPEN batches in the current year; return an empty list if the course, domain or provider is inactive.
    @Override
    public List<CourseBatch> getOpenBatchesByCourse(Long courseId) {
        access.current(); Course course = findCourse(courseId);
        List<CourseBatch> result = new ArrayList<>();
        if (!Boolean.TRUE.equals(course.getIsActive()) || !Boolean.TRUE.equals(course.getCourseDomain().getIsActive())
                || !Boolean.TRUE.equals(course.getTrainingProvider().getIsActive())) return result;
        for (CourseBatch batch : batches.findByCourse_CourseIdAndBatchStatusOrderByStartDateAscStartTimeAsc(courseId, CourseBatchStatus.OPEN)) {
            if (batch.getStartDate().isAfter(time.today()) && batch.getStartDate().getYear() == time.today().getYear()) result.add(batch);
        }
        return result;
    }

    // 管理员校验课程、费用和日期后新建批次，默认状态为 OPEN，可立即接受申请。
    // Let an admin validate the course, fee and dates and create an OPEN batch that accepts applications immediately.
    @Override
    @Transactional(isolation = Isolation.SERIALIZABLE)
    public CourseBatch createBatch(Long courseId, LocalDate startDate, LocalTime startTime, BigDecimal duration, BigDecimal courseFee, Integer batchSize) {
        access.admin(); Course course = findCourse(courseId);
        validator.validateBatch(course, startDate, startTime, duration, courseFee);
        // 使用现有 OPEN 状态表示批次已开放，可以接受申请。
        // OPEN is the existing enum value for an active batch accepting applications.
        return batches.save(new CourseBatch(course, CourseBatchStatus.OPEN, startDate, duration, courseFee, startTime, batchSize));
    }

    // 管理员可调整人数上限，但不得低于已占用名额；已有申请历史时，日期、时间、时长和费用保持不变。
    // Admins may adjust capacity without going below occupied seats; any application history preserves the schedule and fee.
    @Override
    // 等待批次锁后读取最新已提交人数，避免旧事务快照遗漏刚成功的申请。
    // Read the latest committed count after acquiring the batch lock, avoiding a stale transaction snapshot.
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public CourseBatch updateBatch(Long batchId, LocalDate startDate, LocalTime startTime, BigDecimal duration, BigDecimal courseFee, Integer batchSize) {
        access.admin(); CourseBatch batch = lock(batchId);
        if (batch.getBatchStatus() == CourseBatchStatus.CANCELLED) throw new IllegalStateException("Cancelled batches cannot be changed");
        validator.validateBatch(batch.getCourse(), startDate, startTime, duration, courseFee);
        boolean changed = !batch.getStartDate().equals(startDate) || !batch.getStartTime().equals(startTime)
                || batch.getDuration().compareTo(duration) != 0 || batch.getCourseFee().compareTo(courseFee) != 0;
        // 未保存预占快照，因此即使只剩历史申请，也必须保留原批次的费用和日期。
        // There is no reservation snapshot. Preserve the original facts even for historical applications.
        if (changed && applications.existsByCourseBatch_BatchId(batchId))
            throw new IllegalStateException("A batch with application history cannot change its dates, duration or fee; create another batch instead");
        // 与报名共用批次写锁，避免降低上限时与新申请竞争。
        // Share the submission batch lock so lowering capacity cannot race with new applications.
        batch.setBatchSize(batchSize);
        if (batchSize < applications.countOccupiedSeats(batchId))
            throw new IllegalStateException("Batch size cannot be lower than the number of occupied seats");
        batch.setStartDate(startDate); batch.setStartTime(startTime);
        batch.setDuration(duration); batch.setCourseFee(courseFee);
        return batches.save(batch);
    }

    // 管理员校验课程和日期后，将 CLOSED 批次重新开放为 OPEN。
    // Let an admin validate the course and dates and reopen a CLOSED batch as OPEN.
    @Override
    @Transactional(isolation = Isolation.SERIALIZABLE)
    public void openRegistration(Long batchId) {
        access.admin(); CourseBatch batch = lock(batchId);
        validator.validateBatch(batch.getCourse(), batch.getStartDate(), batch.getStartTime(), batch.getDuration(), batch.getCourseFee());
        batch.openRegistration();
    }

    // 管理员将 OPEN 批次改为 CLOSED，停止接收新申请，保留已有申请。
    // Let an admin change an OPEN batch to CLOSED, stopping new applications while retaining existing ones.
    @Override
    @Transactional(isolation = Isolation.SERIALIZABLE)
    public void closeRegistration(Long batchId) {
        access.admin(); lock(batchId).closeRegistration();
    }

    // 管理员在开课前取消批次，同时取消其待审批或已批准申请并返还额度；所有操作在同一事务中完成。
    // Let an admin cancel a batch before it starts, cancel its pending or approved applications and restore their allowances within one transaction.
    @Override
    @Transactional(isolation = Isolation.SERIALIZABLE)
    public void cancelBatch(Long batchId) {
        access.admin(); CourseBatch batch = lock(batchId);
        validator.requireBeforeStart(batch);
        batch.cancel();
        // 在同一个事务中取消批次，并返还每条有效申请占用的额度。
        // Cancel the batch and release every active reservation in one transaction.
        for (CourseApplication item : applications.findByCourseBatch_BatchIdOrderByTrainingBalance_EmployeeIdAsc(batchId)) {
            CourseApplication application = ServiceChecks.found(applications.findForUpdate(item.getApplicationId()), "Course application");
            if (validator.isActive(application)) {
                application.cancel();
                reservations.release(application);
            } else if (application.getApplicationStatus() == ApplicationStatus.COMPLETED) {
                throw new IllegalStateException("A batch with completed training cannot be cancelled");
            }
        }
    }

    // 检查课程 ID 合法后查询课程；不存在时抛出异常，供批次相关方法复用。
    // Validate the course ID and load the course or fail if missing, for reuse by batch operations.
    private Course findCourse(Long id) {
        ServiceChecks.id(id, "Course ID");
        return ServiceChecks.found(courses.findById(id), "Course");
    }

    // 检查批次 ID 后以写锁读取批次，供同一事务中的修改、开放、关闭或取消操作使用。
    // Validate the batch ID and acquire its write lock for an update, reopening, closure or cancellation within the same transaction.
    private CourseBatch lock(Long id) {
        ServiceChecks.id(id, "Batch ID");
        return ServiceChecks.found(batches.findForUpdate(id), "Course batch");
    }
}
