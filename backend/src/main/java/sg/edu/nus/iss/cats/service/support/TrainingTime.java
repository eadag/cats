package sg.edu.nus.iss.cats.service.support;

import java.time.Clock;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import org.springframework.stereotype.Component;

@Component
public class TrainingTime {
    private final Clock clock;

    // 创建默认时钟，统一使用 Asia/Singapore 时区取得日期和时间。
    // Create the default clock using the Asia/Singapore time zone for dates and times.
    public TrainingTime() {
        this(Clock.system(ZoneId.of("Asia/Singapore")));
    }

    // 保存调用方提供的时钟，方便测试固定日期或模拟时间变化，而不修改电脑系统时间。
    // Store a supplied clock so tests can fix dates or simulate time changes without changing the computer clock.
    public TrainingTime(Clock clock) {
        this.clock = clock;
    }

    // 按配置时钟取得当前日期；默认时钟使用新加坡时区，测试可以注入固定时钟。
    // Return today's date from the configured clock, using Singapore time by default or an injected fixed clock in tests.
    public LocalDate today() { return LocalDate.now(clock); }
    // 按配置时钟取得当前日期和时间，用于检查课程开始时间和报销支付时间。
    // Return the current date and time from the configured clock for course-start and reimbursement-time checks.
    public LocalDateTime now() { return LocalDateTime.now(clock); }
}
