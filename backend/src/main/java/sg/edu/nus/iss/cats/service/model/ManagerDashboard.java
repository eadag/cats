package sg.edu.nus.iss.cats.service.model;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.List;
import sg.edu.nus.iss.cats.enums.ApplicationStatus;

// 经理首页只读数据，不返回员工凭证、余额或实体对象。
// Read-only manager home data excludes employee credentials, balances and entity objects.
public record ManagerDashboard(String fullName, long pendingClaims, List<Training> applications) {
    // duration 保留日历跨度供半天标识使用，endDate 由统一日期计算器推算。
    // Preserve calendar-span duration for half-day labels and derive endDate using the shared calculator.
    public record Training(Long applicationId, Long employeeId, String employeeName, String courseName,
            ApplicationStatus status, LocalDate startDate, LocalDate endDate, LocalTime startTime,
            BigDecimal duration) {}
}
