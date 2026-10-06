package sg.edu.nus.iss.cats.service.model;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.util.List;
import sg.edu.nus.iss.cats.enums.ApplicationStatus;

// 团队培训只读响应，不暴露实体、账号凭证或附件存储信息。
// Read-only team training responses without entities, account credentials or attachment storage information.
public record TeamTraining(int year, List<Member> members) {
    // null 余额表示尚未初始化，与已经用完的零余额区分。
    // Null balances mean not yet allocated and differ from an exhausted zero balance.
    public record Member(Long employeeId, String fullName, String designationName,
        BigDecimal remainingBudget, BigDecimal remainingDays, BigDecimal reimbursedThisYear) {}
    public record Detail(int year, Member member, List<Training> records) {}
    public record Training(Long applicationId, String courseName, String domainName, String categoryName,
        String providerName, LocalDate startDate, LocalDate endDate, LocalTime startTime, BigDecimal trainingDays,
        BigDecimal courseFee, ApplicationStatus status, String justification, String dissemination,
        String experienceComments, LocalDateTime completedAt) {}
}
