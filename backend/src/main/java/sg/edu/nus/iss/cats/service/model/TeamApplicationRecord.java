package sg.edu.nus.iss.cats.service.model;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;

import com.fasterxml.jackson.annotation.JsonProperty;

import sg.edu.nus.iss.cats.enums.ApplicationStatus;
import sg.edu.nus.iss.cats.helper.BusinessNumber;

// 直属团队审批页面的只读详情，不序列化实体、密码或员工个人余额。
// Read-only direct-team review details without entities, passwords or employees' personal balances.
// decision 保留原审批决定，status 表示后续完成或取消后的当前状态。
// decision retains the original review outcome while status reflects later completion or cancellation.
public record TeamApplicationRecord(Long applicationId, Long courseId, Long employeeId, String employeeName, String courseName,
        String domainName, String categoryName, String providerName, LocalDate startDate, LocalDate endDate,
        LocalTime startTime, BigDecimal trainingDays, BigDecimal courseFee, ApplicationStatus status,
        String justification, String dissemination, LocalDateTime submittedAt, LocalDateTime reviewedAt,
        String reviewerName, String reviewComment, ApplicationStatus decision, Integer version, boolean canApprove) {
    // 根据主键返回课程编号，不增加数据库字段。
    // Derive the course number from its key without adding a database column.
    @JsonProperty("courseCode")
    public String courseCode() { return BusinessNumber.course(courseId); }

    // 根据主键返回申请编号，不增加数据库字段。
    // Derive the application number from its key without adding a database column.
    @JsonProperty("applicationNumber")
    public String applicationNumber() { return BusinessNumber.application(applicationId); }

    // 展示员工编号，关联查询继续使用数字主键。
    // Expose the employee number while keeping numeric keys for associations.
    @JsonProperty("employeeNumber")
    public String employeeNumber() { return BusinessNumber.employee(employeeId); }
}
