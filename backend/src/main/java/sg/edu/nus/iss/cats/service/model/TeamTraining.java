package sg.edu.nus.iss.cats.service.model;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.util.List;

import com.fasterxml.jackson.annotation.JsonProperty;

import sg.edu.nus.iss.cats.enums.ApplicationStatus;
import sg.edu.nus.iss.cats.helper.BusinessNumber;

// 团队培训只读响应，不暴露实体、账号凭证或附件存储信息。
// Read-only team training responses without entities, account credentials or attachment storage information.
public record TeamTraining(int year, List<Member> members) {
    // null 余额表示尚未初始化，与已经用完的零余额区分。
    // Null balances mean not yet allocated and differ from an exhausted zero balance.
    public record Member(Long employeeId, String fullName, String designationName,
        BigDecimal remainingBudget, BigDecimal remainingDays, BigDecimal reimbursedThisYear) {
        // 展示员工编号，关联查询继续使用数字主键。
        // Expose the employee number while keeping numeric keys for associations.
        @JsonProperty("employeeNumber")
        public String employeeNumber() { return BusinessNumber.employee(employeeId); }
    }
    public record Detail(int year, Member member, List<Training> records) {}
    public record Training(Long applicationId, Long courseId, String courseName, String domainName, String categoryName,
        String providerName, LocalDate startDate, LocalDate endDate, LocalTime startTime, BigDecimal trainingDays,
        BigDecimal courseFee, ApplicationStatus status, String justification, String dissemination,
        String experienceComments, LocalDateTime completedAt) {
        // 根据主键返回课程编号，不增加数据库字段。
        // Derive the course number from its key without adding a database column.
        @JsonProperty("courseCode")
        public String courseCode() { return BusinessNumber.course(courseId); }

        // 根据主键返回申请编号，不增加数据库字段。
        // Derive the application number from its key without adding a database column.
        @JsonProperty("applicationNumber")
        public String applicationNumber() { return BusinessNumber.application(applicationId); }
    }
}
