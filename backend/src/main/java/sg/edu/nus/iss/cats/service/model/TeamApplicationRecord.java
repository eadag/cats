package sg.edu.nus.iss.cats.service.model;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import sg.edu.nus.iss.cats.enums.ApplicationStatus;

// 直属团队审批页面的只读详情，不序列化实体、密码或员工个人余额。
// Read-only direct-team review details without entities, passwords or employees' personal balances.
// decision 保留原审批决定，status 表示后续完成或取消后的当前状态。
// decision retains the original review outcome while status reflects later completion or cancellation.
public record TeamApplicationRecord(Long applicationId, String employeeName, String courseName,
        String domainName, String categoryName, String providerName, LocalDate startDate, LocalDate endDate,
        LocalTime startTime, BigDecimal trainingDays, BigDecimal courseFee, ApplicationStatus status,
        String justification, String dissemination, LocalDateTime submittedAt, LocalDateTime reviewedAt,
        String reviewerName, String reviewComment, ApplicationStatus decision, Integer version, boolean canApprove) {}
