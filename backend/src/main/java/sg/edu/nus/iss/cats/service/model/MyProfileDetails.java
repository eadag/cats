package sg.edu.nus.iss.cats.service.model;

import java.math.BigDecimal;

import com.fasterxml.jackson.annotation.JsonProperty;

import sg.edu.nus.iss.cats.helper.BusinessNumber;

// 仅包含当前登录员工可查看的个人资料，不包含密码或经理的联系方式。
// Only expose the current employee's profile, without passwords or manager contact details.
public record MyProfileDetails(Long employeeId, String username, String fullName, String email, String jobTitle,
        String designationName, String reportingManagerName, BigDecimal annualBudget,
        BigDecimal annualTrainingDays, Allowance allowance) {
    // 环形图依据余额关联的额度标准计算，避免员工调职后混用新的职位标准。
    // Base balance rings on the balance's designation, avoiding mismatched totals after a job change.
    public record Allowance(BigDecimal remainingBudget, BigDecimal remainingDays,
            BigDecimal totalBudget, BigDecimal totalDays, String designationName) {}

    // 展示员工编号，关联查询继续使用数字主键。
    // Expose the employee number while keeping numeric keys for associations.
    @JsonProperty("employeeNumber")
    public String employeeNumber() { return BusinessNumber.employee(employeeId); }
}
