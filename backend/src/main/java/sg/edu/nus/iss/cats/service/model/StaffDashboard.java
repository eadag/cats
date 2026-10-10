package sg.edu.nus.iss.cats.service.model;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.util.List;

import com.fasterxml.jackson.annotation.JsonProperty;

import sg.edu.nus.iss.cats.enums.ApplicationStatus;
import sg.edu.nus.iss.cats.enums.ClaimStatus;
import sg.edu.nus.iss.cats.helper.BusinessNumber;

// 首页只读数据，不携带实体代理、密码或其他员工的记录。
// Read-only home data without entity proxies, passwords or other employees' records.
public record StaffDashboard(String fullName, String jobTitle, String designationName,
        Allowance allowance, List<Training> applications, List<Claim> claims) {
    public record Allowance(BigDecimal remainingBudget, BigDecimal remainingDays,
        BigDecimal totalBudget, BigDecimal totalDays) {}
    public record Training(Long applicationId, Long courseId, String courseName, ApplicationStatus status,
        LocalDate startDate, LocalTime startTime, BigDecimal duration) {
        // 根据主键返回课程编号，不增加数据库字段。
        // Derive the course number from its key without adding a database column.
        @JsonProperty("courseCode")
        public String courseCode() { return BusinessNumber.course(courseId); }

        // 根据主键返回申请编号，不增加数据库字段。
        // Derive the application number from its key without adding a database column.
        @JsonProperty("applicationNumber")
        public String applicationNumber() { return BusinessNumber.application(applicationId); }
    }
    public record Claim(Long claimId, Long courseId, String courseName, ClaimStatus status,
        BigDecimal amount, LocalDateTime reimbursedAt) {
        // 根据主键返回课程编号，不增加数据库字段。
        // Derive the course number from its key without adding a database column.
        @JsonProperty("courseCode")
        public String courseCode() { return BusinessNumber.course(courseId); }

        // 根据主键返回报销编号，不增加数据库字段。
        // Derive the claim number from its key without adding a database column.
        @JsonProperty("claimNumber")
        public String claimNumber() { return BusinessNumber.claim(claimId); }
    }
}
