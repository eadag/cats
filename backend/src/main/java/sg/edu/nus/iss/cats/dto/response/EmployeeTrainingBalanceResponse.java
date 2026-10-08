package sg.edu.nus.iss.cats.dto.response;

import com.fasterxml.jackson.annotation.JsonProperty;
import sg.edu.nus.iss.cats.support.BusinessNumber;
import sg.edu.nus.iss.cats.entity.EmployeeTrainingBalance;
import java.util.ArrayList;
import java.util.List;
import java.math.BigDecimal;
import java.time.*;

// 返回公开字段，不直接序列化 JPA 实体或关联对象图。
// Expose selected fields without serializing JPA entities or their object graphs.
public record EmployeeTrainingBalanceResponse(
    Long employeeId, 
    Long budgetDesignationId, 
    BigDecimal remainingBalance, 
    BigDecimal remainingDays, 
    LocalDateTime createdAt, 
    LocalDateTime updatedAt
) {
    // 将实体的公开字段转换为响应，不访问关联对象的非 ID 属性。
    // Map public entity fields to a response without reading non-ID properties of associated objects.
    public static EmployeeTrainingBalanceResponse from(EmployeeTrainingBalance item) {
        return new EmployeeTrainingBalanceResponse(item.getEmployeeId(), item.getBudgetDesignation().getDesignationId(), item.getRemainingBalance(),
            item.getRemainingDays(), item.getCreateDate(), item.getUpdateDate());
    }

    // 用普通循环转换列表，不使用 lambda，也不返回实体集合。
    // Convert the list with a regular loop, without lambdas or entity collections in the response.
    public static List<EmployeeTrainingBalanceResponse> fromList(List<EmployeeTrainingBalance> items) {
        List<EmployeeTrainingBalanceResponse> responses = new ArrayList<>();
        for (EmployeeTrainingBalance item : items) {
            responses.add(from(item));
        }
        return responses;
    }

    // 展示员工编号，关联查询继续使用数字主键。
    // Expose the employee number while keeping numeric keys for associations.
    @JsonProperty("employeeNumber")
    public String employeeNumber() { return BusinessNumber.employee(employeeId); }
}
