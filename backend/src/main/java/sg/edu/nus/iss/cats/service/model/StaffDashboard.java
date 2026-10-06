package sg.edu.nus.iss.cats.service.model;

import java.math.BigDecimal;
import java.time.*;
import java.util.List;
import sg.edu.nus.iss.cats.enums.*;

// 首页只读数据，不携带实体代理、密码或其他员工的记录。
// Read-only home data without entity proxies, passwords or other employees' records.
public record StaffDashboard(String fullName, String jobTitle, String designationName,
        Allowance allowance, List<Training> applications, List<Claim> claims) {
    public record Allowance(BigDecimal remainingBudget, BigDecimal remainingDays,
        BigDecimal totalBudget, BigDecimal totalDays) {}
    public record Training(Long applicationId, String courseName, ApplicationStatus status,
        LocalDate startDate, LocalTime startTime, BigDecimal duration) {}
    public record Claim(Long claimId, String courseName, ClaimStatus status,
        BigDecimal amount, LocalDateTime reimbursedAt) {}
}
