package sg.edu.nus.iss.cats.service.calculation;

import java.time.DayOfWeek;
import java.math.BigDecimal;
import sg.edu.nus.iss.cats.entity.CourseBatch;
import sg.edu.nus.iss.cats.entity.Course;
import sg.edu.nus.iss.cats.enums.CourseCategoryName;
import java.time.LocalDate;
import java.util.List;
import org.springframework.stereotype.Component;
import sg.edu.nus.iss.cats.entity.PublicHoliday;
import sg.edu.nus.iss.cats.repository.PublicHolidayRepository;

@Component
public class TrainingDayCalculator {
    private final PublicHolidayRepository holidays;

    // 通过构造器接收并保存所需的 Repository 或辅助组件，供工作日和培训天数计算使用；依赖由 Spring 注入。
    // Receive and retain the repositories or helpers needed for working-day and training-day calculations; Spring supplies these dependencies.
    public TrainingDayCalculator(PublicHolidayRepository holidays) { this.holidays = holidays; }

    // 计算包含起止日期在内的工作日数量，排除周末和公共假期；重叠假期只扣除同一天一次。
    // Count working days in the inclusive period, excluding weekends and public holidays and counting overlapping holiday dates only once.
    public long countWorkingDays(LocalDate start, LocalDate end) {
        checkRange(start, end);
        List<PublicHoliday> records = holidays.findByHolidayStartDateLessThanEqualOrderByHolidayStartDateAsc(end);
        long days = 0;
        LocalDate date = start;
        while (!date.isAfter(end)) {
            if (isWorkingDay(date, records)) days++;
            date = date.plusDays(1);
        }
        return days;
    }

    // 判断某天是否为工作日：既不是周末，也不落在任何公共假期区间内。
    // Check whether a date is a working day: it is neither a weekend nor within any public holiday period.
    public boolean isWorkingDay(LocalDate date) {
        if (date == null) throw new IllegalArgumentException("Date is required");
        return isWorkingDay(date, holidays.findByHolidayStartDateLessThanEqualOrderByHolidayStartDateAsc(date));
    }

    // 使用调用方已查询的假期列表判断工作日，避免逐日计算时反复访问数据库。
    // Check a working date against the supplied holiday list, avoiding repeated database queries while iterating through dates.
    private boolean isWorkingDay(LocalDate date, List<PublicHoliday> records) {
        if (date.getDayOfWeek() == DayOfWeek.SATURDAY || date.getDayOfWeek() == DayOfWeek.SUNDAY) return false;
        for (PublicHoliday holiday : records) {
            LocalDate end = holiday.getHolidayStartDate().plusDays(holiday.getHolidayDuration() - 1L);
            if (!date.isBefore(holiday.getHolidayStartDate()) && !date.isAfter(end)) return false;
        }
        return true;
    }

    // 由开始日和日历跨度推算结束日；向上取整后推算结束日期，含半天的课程在最后一天只上半天。
    // Derive the end date from the start and calendar span; round up the span and treat the final date as half a day for fractional durations.
    public LocalDate endDate(LocalDate start, BigDecimal duration) {
        if (start == null || duration == null || duration.signum() <= 0)
            throw new IllegalArgumentException("Start date and a positive duration are required");
        if (duration.remainder(new BigDecimal("0.5")).signum() != 0 || duration.compareTo(new BigDecimal("366")) > 0)
            throw new IllegalArgumentException("Duration must use half-day increments up to 366 calendar days");
        return start.plusDays(duration.setScale(0, java.math.RoundingMode.CEILING).longValueExact() - 1L);
    }

    // 读取批次的开始日期和时长，复用日期计算方法返回结束日；不新增或保存结束日期字段。
    // Read the batch start date and duration and reuse the date calculation to return its end date, without adding or persisting an end-date field.
    public LocalDate endDate(CourseBatch batch) {
        return endDate(batch.getStartDate(), batch.getDuration());
    }

    // 计算批次实际占用的培训天数；内部半天在工作日计 0.5，其余批次排除周末和假期后计数。
    // Calculate a batch's charged training days; an internal half-day on a working date counts as 0.5, while other batches exclude weekends and holidays.
    public BigDecimal trainingDays(CourseBatch batch) {
        LocalDate end = endDate(batch);
        Course.validateDuration(batch.getCourse().getCourseCategory(), batch.getDuration());
        BigDecimal days = BigDecimal.valueOf(countWorkingDays(batch.getStartDate(), end));
        // 末日为工作日时只计半天；假期或周末不额外扣减半天。
        // Count only half of the final working date; never subtract half a day from a holiday or weekend.
        if (batch.getDuration().remainder(BigDecimal.ONE).signum() != 0 && isWorkingDay(end))
            days = days.subtract(new BigDecimal("0.5"));
        return days;
    }

    // 按包含首尾日期的区间判断两个批次是否重叠；当前没有结束时间，因此不会区分同一天的上午和下午。
    // Check overlap using inclusive date ranges; no end time is stored, so morning and afternoon sessions on the same date are not distinguished.
    public boolean overlaps(CourseBatch first, CourseBatch second) {
        return !endDate(first).isBefore(second.getStartDate())
                && !endDate(second).isBefore(first.getStartDate());
    }

    // 校验起止日期非空、顺序正确，且包含首尾在内的跨度不超过 366 天；非法参数直接抛出异常。
    // Require nonnull chronological dates and an inclusive span of no more than 366 days, rejecting invalid input.
    private void checkRange(LocalDate start, LocalDate end) {
        if (start == null || end == null || end.isBefore(start))
            throw new IllegalArgumentException("A valid chronological date range is required");
        if (end.toEpochDay() - start.toEpochDay() >= 366)
            throw new IllegalArgumentException("A training period cannot exceed 366 calendar days");
    }
}
