package sg.edu.nus.iss.cats.service.model;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.List;

import com.fasterxml.jackson.annotation.JsonProperty;

import sg.edu.nus.iss.cats.enums.ApplicationStatus;
import sg.edu.nus.iss.cats.helper.BusinessNumber;

// 经理首页只读数据，不返回员工凭证、余额或实体对象。
// Read-only manager home data excludes employee credentials, balances and entity objects.
public record ManagerDashboard(String fullName, long pendingClaims, List<Training> applications) {
    // duration 保留日历跨度供半天标识使用，endDate 由统一日期计算器推算。
    // Preserve calendar-span duration for half-day labels and derive endDate using the shared calculator.
    public record Training(Long applicationId, Long courseId, Long employeeId, String employeeName, String courseName,
            ApplicationStatus status, LocalDate startDate, LocalDate endDate, LocalTime startTime,
            BigDecimal duration) {

        // 展示员工编号，关联查询继续使用数字主键。
        // Expose the employee number while keeping numeric keys for associations.
        @JsonProperty("employeeNumber")
        public String employeeNumber() { return BusinessNumber.employee(employeeId); }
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
