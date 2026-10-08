package sg.edu.nus.iss.cats.dto.response;

import com.fasterxml.jackson.annotation.JsonProperty;
import sg.edu.nus.iss.cats.support.BusinessNumber;
import sg.edu.nus.iss.cats.entity.Employee;
import java.util.ArrayList;
import java.util.List;
import java.time.*;

// 返回公开字段，不直接序列化 JPA 实体或关联对象图。
// Expose selected fields without serializing JPA entities or their object graphs.
public record EmployeeResponse(
    Long employeeId, 
    String username, 
    String fullName, 
    String email, 
    String jobTitle,
    boolean isActive,
    Long reportingManagerId, 
    Long designationId, 
    List<RoleResponse> roles, 
    LocalDateTime createdAt, 
    LocalDateTime updatedAt
) {
    // 将员工资料及预加载的角色转换为响应，不返回密码哈希。
    // Map employee details and prefetched roles without returning the password hash.
    public static EmployeeResponse from(Employee item) {
        return new EmployeeResponse(item.getEmployeeId(), item.getUsername(), item.getFullName(), item.getEmail(), item.getJobTitle(), item.getIsActive(),
            item.getReportingManager() == null ? null : item.getReportingManager().getEmployeeId(),
            item.getDesignation().getDesignationId(), RoleResponse.fromList(new ArrayList<>(item.getRoles())),
            item.getCreateAt(), item.getUpdateAt());
    }

    // 用普通循环转换列表，不使用 lambda，也不返回实体集合。
    // Convert the list with a regular loop, without lambdas or entity collections in the response.
    public static List<EmployeeResponse> fromList(List<Employee> items) {
        List<EmployeeResponse> responses = new ArrayList<>();
        for (Employee item : items) {
            responses.add(from(item));
        }
        return responses;
    }

    // 展示员工编号，关联查询继续使用数字主键。
    // Expose the employee number while keeping numeric keys for associations.
    @JsonProperty("employeeNumber")
    public String employeeNumber() { return BusinessNumber.employee(employeeId); }
}
