package sg.edu.nus.iss.cats.service.model;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;

import com.fasterxml.jackson.annotation.JsonProperty;

import sg.edu.nus.iss.cats.enums.ApplicationStatus;
import sg.edu.nus.iss.cats.helper.BusinessNumber;

// 个人申请列表的只读数据，保留课程停用后仍需展示的历史资料。
// Read-only personal application data, retaining historical details when courses become inactive.
// 人数上限来自当前批次，不是报名时的历史快照。
// Capacity reflects the current batch limit, not a snapshot taken at submission.
public record PersonalApplicationRecord(Long applicationId, Long courseId, String courseName, String domainName,
        String categoryName, String providerName, LocalDate startDate, LocalTime startTime,
        BigDecimal trainingDays, BigDecimal courseFee, Integer batchSize, long enrolledCount, ApplicationStatus status,
        String justification, String dissemination, String reviewComment, String experienceComments, Integer satisfactionRating,
        LocalDateTime submittedAt, LocalDateTime completedAt, Integer version, boolean canEdit, boolean canWithdraw, boolean canComplete) {
    // 根据主键返回课程编号，不增加数据库字段。
    // Derive the course number from its key without adding a database column.
    @JsonProperty("courseCode")
    public String courseCode() { return BusinessNumber.course(courseId); }

    // 根据主键返回申请编号，不增加数据库字段。
    // Derive the application number from its key without adding a database column.
    @JsonProperty("applicationNumber")
    public String applicationNumber() { return BusinessNumber.application(applicationId); }
}
