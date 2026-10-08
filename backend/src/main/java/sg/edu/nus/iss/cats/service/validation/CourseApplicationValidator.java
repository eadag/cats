package sg.edu.nus.iss.cats.service.validation;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.List;
import org.springframework.stereotype.Component;
import sg.edu.nus.iss.cats.entity.*;
import sg.edu.nus.iss.cats.enums.*;
import sg.edu.nus.iss.cats.service.calculation.TrainingDayCalculator;
import sg.edu.nus.iss.cats.service.support.ServiceChecks;
import sg.edu.nus.iss.cats.service.support.TrainingTime;

@Component
public class CourseApplicationValidator {
    private final TrainingDayCalculator calculator;
    private final TrainingTime time;

    // 通过构造器接收并保存所需的 Repository 或辅助组件，供申请日期和业务条件校验使用；依赖由 Spring 注入。
    // Receive and retain the repositories or helpers needed for application-date and business-rule validation; Spring supplies these dependencies.
    public CourseApplicationValidator(TrainingDayCalculator calculator, TrainingTime time) {
        this.calculator = calculator;
        this.time = time;
    }

    // 检查课程及关联对象启用、日期在当年未来、起止日为工作日；内部课程免费且可半天，其他类别须收费且为整数跨度。
    // Validate active course associations, a future current-year period and working endpoints; internal training is free and may be half-day, while other categories require a positive fee and whole calendar span.
    public void validateBatch(Course course, LocalDate start, LocalTime startTime,
            BigDecimal duration, BigDecimal fee) {
        requireActiveCourse(course);
        Course.validateDuration(course.getCourseCategory(), duration);
        ServiceChecks.nonNegative(fee, "Course fee");
        LocalDate end = calculator.endDate(start, duration);
        if (startTime == null) throw new IllegalArgumentException("Start time is required");
        if (!start.isAfter(time.today())) throw new IllegalArgumentException("The course must start on a future date");
        if (start.getYear() != time.today().getYear() || end.getYear() != start.getYear())
            throw new IllegalArgumentException("Only courses within the current calendar year are supported");
        if (!calculator.isWorkingDay(start) || !calculator.isWorkingDay(end))
            throw new IllegalArgumentException("Course start and end dates must be working days");
        boolean internal = course.getCourseCategory().getCategoryName() == CourseCategoryName.INTERNAL;
        if (!internal && duration.remainder(BigDecimal.ONE).signum() != 0)
            throw new IllegalArgumentException("Half-day sessions are only allowed for internal training");
        if (internal && fee.signum() != 0)
            throw new IllegalArgumentException("Internal training must be free");
        if (!internal && fee.signum() <= 0)
            throw new IllegalArgumentException("External courses and professional certifications require a positive fee");
    }

    // 综合检查批次开放、课程规则、资金和天数足够，以及与已有有效申请不撞课；只校验，不扣额度。
    // Check an open batch, valid course rules, sufficient money and days and no overlap with active applications; validate without deducting allowance.
    public void validateSubmission(CourseBatch batch, EmployeeTrainingBalance balance,
            List<CourseApplication> existing) {
        if (batch.getBatchStatus() != CourseBatchStatus.OPEN)
            throw new IllegalStateException("The course batch is not open for applications");
        validateBatch(batch.getCourse(), batch.getStartDate(), batch.getStartTime(),
                batch.getDuration(), batch.getCourseFee());
        if (!balance.hasEnoughBudget(batch.getCourseFee()) || !balance.hasEnoughDays(calculator.trainingDays(batch)))
            throw new IllegalStateException("Insufficient training budget or training days");
        for (CourseApplication application : existing) {
            if (isActive(application) && calculator.overlaps(batch, application.getCourseBatch()))
                throw new IllegalStateException("The course overlaps an existing pending or approved application");
        }
    }

    // 判断申请是否仍占用安排：待审批的 APPLIED、UPDATED 或已批准的 APPROVED 返回 true。
    // Return true when an application still occupies the schedule: APPLIED, UPDATED or APPROVED.
    public boolean isActive(CourseApplication application) {
        return application.isPendingReview() || application.getApplicationStatus() == ApplicationStatus.APPROVED;
    }

    // 为界面提供与写操作相同的开课前判断，最终提交仍重新校验。
    // Provide the same pre-start check for the UI; mutations still validate again at submission.
    public boolean isBeforeStart(CourseBatch batch) {
        return time.now().isBefore(batch.getStartDate().atTime(batch.getStartTime()));
    }

    // 按开始日期和开始时间检查课程尚未开始；已经到达或超过开始时刻则抛出异常。
    // Require the current time to be before the batch's start date and time, failing at or after the start.
    public void requireBeforeStart(CourseBatch batch) {
        if (!isBeforeStart(batch))
            throw new IllegalStateException("The course has already started");
    }

    // 页面和完成写操作复用同一结束日期规则，不依赖浏览器时钟。
    // Share the same end-date rule between the listing and completion mutation, independent of the browser clock.
    public boolean isCompletedPeriod(CourseBatch batch) {
        return time.today().isAfter(calculator.endDate(batch));
    }

    // 要求当前日期晚于课程最后一天；由于没有结束时间，最后一天当天也不能标记完成。
    // Require today's date to be after the final course date; without an end time, completion is unavailable on that final date itself.
    public void requireCompletedPeriod(CourseBatch batch) {
        // 表中没有结束时间，所以只能在课程最后一天结束后标记完成。
        // The schema has no end time; completion is available after the final calendar date.
        if (!isCompletedPeriod(batch))
            throw new IllegalStateException("The course period has not finished");
    }

    // 要求课程、课程领域和培训机构全部启用；任一停用则拒绝相关操作。
    // Require the course, domain and training provider to all be active, rejecting the operation if any is inactive.
    private void requireActiveCourse(Course course) {
        if (!Boolean.TRUE.equals(course.getIsActive())
                || !Boolean.TRUE.equals(course.getCourseDomain().getIsActive())
                || !Boolean.TRUE.equals(course.getTrainingProvider().getIsActive()))
            throw new IllegalStateException("The course, domain and training provider must be active");
    }
}
