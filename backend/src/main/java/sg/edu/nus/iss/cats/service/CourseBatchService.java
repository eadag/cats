package sg.edu.nus.iss.cats.service;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.List;
import sg.edu.nus.iss.cats.entity.CourseBatch;

public interface CourseBatchService {
    // 在事务内复用培训天数规则，返回排除周末和公共假期后的实际天数。
    // Reuse training-day rules within a transaction, excluding weekends and public holidays.
    BigDecimal getTrainingDays(Long batchId);

    // 查询批次实际占用名额，不返回其他员工的申请资料。
    // Return occupied seats without exposing other employees' application details.
    long getEnrolledCount(Long batchId);

    // 登录后查询批次详情；所属课程已停用时，仅管理员可通过此方法查看。
    // Return batch details to an authenticated user; only admins may use this method for an inactive parent course.
    CourseBatch getCourseBatchById(Long batchId);
    // 管理员查询指定课程的全部批次，按开始日期和时间排序。
    // Let an admin list every batch of a course, ordered by start date and time.
    List<CourseBatch> getBatchByCourse(Long courseId);
    // 查询当年未来开始的 OPEN 批次；课程、课程领域或机构停用时返回空列表。
    // List future OPEN batches in the current year; return an empty list if the course, domain or provider is inactive.
    List<CourseBatch> getOpenBatchesByCourse(Long courseId);
    // 管理员校验课程、费用和日期后新建批次，默认状态为 OPEN，可立即接受申请。
    // Let an admin validate the course, fee and dates and create an OPEN batch that accepts applications immediately.
    CourseBatch createBatch(Long courseId, LocalDate startDate, LocalTime startTime, BigDecimal duration, BigDecimal courseFee, Integer batchSize);
    // 管理员可调整人数上限，但不得低于已占用名额；已有申请历史时，日期、时间、时长和费用保持不变。
    // Admins may adjust capacity without going below occupied seats; any application history preserves the schedule and fee.
    CourseBatch updateBatch(Long batchId, LocalDate startDate, LocalTime startTime, BigDecimal duration, BigDecimal courseFee, Integer batchSize);
    // 管理员校验课程和日期后，将 CLOSED 批次重新开放为 OPEN。
    // Let an admin validate the course and dates and reopen a CLOSED batch as OPEN.
    void openRegistration(Long batchId);
    // 管理员将 OPEN 批次改为 CLOSED，停止接收新申请，保留已有申请。
    // Let an admin change an OPEN batch to CLOSED, stopping new applications while retaining existing ones.
    void closeRegistration(Long batchId);
    // 管理员在开课前取消批次，同时取消其待审批或已批准申请并返还额度；所有操作在同一事务中完成。
    // Let an admin cancel a batch before it starts, cancel its pending or approved applications and restore their allowances within one transaction.
    void cancelBatch(Long batchId);
}
