package sg.edu.nus.iss.cats.controller;

import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.net.URI;
import java.time.*;
import java.util.*;
import org.springframework.http.*;
import org.springframework.web.bind.annotation.*;
import sg.edu.nus.iss.cats.service.*;
import sg.edu.nus.iss.cats.dto.request.*;
import sg.edu.nus.iss.cats.dto.response.*;
import sg.edu.nus.iss.cats.enums.*;
import java.nio.charset.StandardCharsets;
import sg.edu.nus.iss.cats.service.model.MyProfileDetails;
import org.springframework.security.crypto.password.PasswordEncoder;

// 接收 HTTP 请求，调用 Service，并返回 DTO；业务权限和事务由 Service 负责。
// Accept HTTP requests, delegate to the service and return DTOs; the service owns permissions and transactions.
@RestController
@RequestMapping("/api/employees")
public class EmployeeController {
    private final EmployeeService service;
    private final PasswordEncoder passwordEncoder;

    // 通过构造器注入业务服务及所需的 Web 辅助组件。
    // Inject the business service and required web helpers through the constructor.
    public EmployeeController(EmployeeService service, PasswordEncoder passwordEncoder) {
        this.service = service;
        this.passwordEncoder = passwordEncoder;
    }

    // 读取当前身份对应的员工资料。
    // Read the profile belonging to the current identity.
    @GetMapping("/me")
    public EmployeeResponse getMyProfile() {
        return EmployeeResponse.from(service.getMyProfile());
    }

    // Staff、Manager 和 Admin 均只能读取自己的详情，不接受前端指定其他员工。
    // Staff, Manager and Admin can read only their own details, never a client-selected employee.
    @GetMapping("/me/details")
    public MyProfileDetails getMyProfileDetails() {
        return service.getMyProfileDetails();
    }

    // 经理查看直属员工。
    // Let a manager view direct reports.
    @GetMapping("/my-team")
    public List<EmployeeResponse> getMyTeam() {
        return EmployeeResponse.fromList(service.getMySubordinates());
    }

    // 管理员查看员工列表。
    // Let an admin list employees.
    @GetMapping("")
    public List<EmployeeResponse> getAllEmployees() {
        return EmployeeResponse.fromList(service.getAllEmployees());
    }

    // 按 ID 查询可查看的员工资料。
    // Read an employee profile after service authorization.
    @GetMapping("/{employeeId}")
    public EmployeeResponse getEmployee(@PathVariable @Positive Long employeeId) {
        return EmployeeResponse.from(service.getEmployeeById(employeeId));
    }

    // 将原始密码在后端编码一次，再调用创建员工服务；不裁剪或记录密码。
    // Encode the raw password once on the server before creating an employee; never trim or log it.
    @PostMapping
    public ResponseEntity<EmployeeResponse> createEmployee(@Valid @RequestBody CreateEmployeeRequest request) {
        // BCrypt 的上限按 UTF-8 字节数计算，中文等字符可能占多个字节。
        // BCrypt limits UTF-8 bytes, so a non-ASCII character can consume several bytes.
        if (request.password().getBytes(StandardCharsets.UTF_8).length > 72) {
            throw new IllegalArgumentException("Password must not exceed 72 UTF-8 bytes");
        }
        String encodedPassword = passwordEncoder.encode(request.password());
        EmployeeResponse response = EmployeeResponse.from(service.createEmployee(
            request.username(), encodedPassword, request.fullName(), request.email(), request.jobTitle(),
            request.designationId(), request.reportingManagerId(), request.roleIds()));
        return ResponseEntity.created(URI.create("/api/employees/" + response.employeeId())).body(response);
    }

    // 管理员修改员工基本资料。
    // Let an admin update employee details.
    @PutMapping("/{employeeId}")
    public EmployeeResponse updateEmployee(@PathVariable @Positive Long employeeId, @Valid @RequestBody UpdateEmployeeRequest request) {
        return EmployeeResponse.from(service.updateEmployee(employeeId, request.fullName(), request.email(), request.jobTitle(), request.designationId()));
    }

    // 停用账号而非删除员工，全部保护规则在 Service 中执行。
    // Deactivate rather than delete the employee, with safeguards enforced by the service.
    @PostMapping("/{employeeId}/deactivate")
    public ResponseEntity<Void> deactivateEmployee(@PathVariable @Positive Long employeeId) {
        service.deactivateEmployee(employeeId);
        return ResponseEntity.noContent().build();
    }

    // 管理员设置或清空直属经理；循环关系检查由 Service 处理。
    // Let an admin set or clear the manager; the service checks for cycles.
    @PutMapping("/{employeeId}/reporting-manager")
    public ResponseEntity<Void> setReportingManager(@PathVariable @Positive Long employeeId, @Valid @RequestBody ReportingManagerRequest request) {
        service.setReportingManager(employeeId, request.reportingManagerId());
        return ResponseEntity.noContent().build();
    }

    // 管理员分配一个已有角色。
    // Let an admin assign an existing role.
    @PutMapping("/{employeeId}/roles/{roleId}")
    public ResponseEntity<Void> assignRole(@PathVariable @Positive Long employeeId, @PathVariable @NotBlank @Size(max = 255) String roleId) {
        service.assignRole(employeeId, roleId);
        return ResponseEntity.noContent().build();
    }

    // 管理员移除角色，保留 Service 中的角色保护规则。
    // Let an admin remove a role subject to service safeguards.
    @DeleteMapping("/{employeeId}/roles/{roleId}")
    public ResponseEntity<Void> removeRole(@PathVariable @Positive Long employeeId, @PathVariable @NotBlank @Size(max = 255) String roleId) {
        service.removeRole(employeeId, roleId);
        return ResponseEntity.noContent().build();
    }

}
