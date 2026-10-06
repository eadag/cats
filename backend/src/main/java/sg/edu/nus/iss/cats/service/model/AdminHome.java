package sg.edu.nus.iss.cats.service.model;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

// 管理首页的只读汇总，不返回账号密码或完整实体。
// Read-only Admin Home summary without credentials or complete entities.
public record AdminHome(String fullName, LocalDate today, Summary summary, Budget budget,
        Alerts alerts, List<Activity> activities) {
    public record Summary(long employees, long activeCourses, long openBatches,
        long pendingApplications, long claimsAwaitingReimbursement) {}
    // 参考额度来自已有余额行关联的职位标准，不代表历史年度实际分配。
    // Reference entitlement uses designation standards for existing balance rows, not historical annual allocations.
    public record Budget(BigDecimal remaining, BigDecimal referenceEntitlement, long allocatedEmployees) {}
    public record Alerts(long missingReportingManager, long missingBalance,
        boolean nextYearHolidaysMissing, long batchesStartingSoon) {}
    public record Activity(String key, LocalDateTime occurredAt, String kind, String description) {}
}
