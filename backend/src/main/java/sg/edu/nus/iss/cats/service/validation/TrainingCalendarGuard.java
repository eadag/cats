package sg.edu.nus.iss.cats.service.validation;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import org.springframework.stereotype.Component;
import sg.edu.nus.iss.cats.entity.CourseApplication;
import sg.edu.nus.iss.cats.entity.CourseBatch;
import sg.edu.nus.iss.cats.repository.CourseApplicationRepository;
import sg.edu.nus.iss.cats.service.calculation.TrainingDayCalculator;

@Component
public class TrainingCalendarGuard {
    private final CourseApplicationRepository applications;
    private final TrainingDayCalculator calculator;

    // 通过构造器接收并保存所需的 Repository 或辅助组件，供公共假期修改前后的历史数据比较使用；依赖由 Spring 注入。
    // Receive and retain the repositories or helpers needed for historical comparisons around public holiday changes; Spring supplies these dependencies.
    public TrainingCalendarGuard(CourseApplicationRepository applications, TrainingDayCalculator calculator) {
        this.applications = applications;
        this.calculator = calculator;
    }

    // 临时保存某批次修改假期前的计算结果，仅用于内存比较，不映射数据库。
    // Temporarily hold a batch calculation before a holiday edit for in-memory comparison, without database mapping.
    // Java 自动生成构造器、batch()、days()、startWorking()、endWorking() 和标准 record 方法。
    // Java generates the constructor, batch(), days(), startWorking(), endWorking() and standard record methods.
    // batch: 被比较的课程批次 / Batch being compared.
    // days: 原计费培训天数 / Previous charged training days.
    // startWorking: 原开始日是否为工作日 / Whether the original start date is a working day.
    // endWorking: 原结束日是否为工作日 / Whether the original end date is a working day.
    public record CalendarSnapshot(CourseBatch batch, BigDecimal days, boolean startWorking, boolean endWorking) {}

    // 为已有申请涉及的每个批次记录当前计费天数和起止日是否为工作日，用于假期修改前后比较；这些值只保存在内存。
    // Capture charged days and endpoint working-day flags once per batch with application history for comparison around holiday edits; these values exist only in memory.
    public List<CalendarSnapshot> capture() {
        List<CalendarSnapshot> result = new ArrayList<>();
        Set<Long> captured = new HashSet<>();
        for (CourseApplication application : applications.findAll()) {
            CourseBatch batch = application.getCourseBatch();
            if (captured.add(batch.getBatchId())) {
                result.add(new CalendarSnapshot(batch, calculator.trainingDays(batch),
                        calculator.isWorkingDay(batch.getStartDate()), calculator.isWorkingDay(calculator.endDate(batch))));
            }
        }
        return result;
    }

    // 重新计算并比较假期修改后的结果；若任一历史批次的天数或起止日工作日属性改变，抛出异常让事务回滚。
    // Recalculate after a calendar edit and fail if any historical batch's charged days or endpoint working-day flags change, causing the surrounding transaction to roll back.
    public void requireUnchanged(List<CalendarSnapshot> previous) {
        for (CalendarSnapshot item : previous) {
            CourseBatch batch = item.batch();
            if (item.days().compareTo(calculator.trainingDays(batch)) != 0
                    || item.startWorking() != calculator.isWorkingDay(batch.getStartDate())
                    || item.endWorking() != calculator.isWorkingDay(calculator.endDate(batch))) {
                throw new IllegalStateException("This holiday change would alter training days for a batch with application history");
            }
        }
    }
}
