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

// 接收 HTTP 请求，调用 Service，并返回 DTO；业务权限和事务由 Service 负责。
// Accept HTTP requests, delegate to the service and return DTOs; the service owns permissions and transactions.
@RestController
@RequestMapping("/api/training-balances")
public class EmployeeTrainingBalanceController {
    private final EmployeeTrainingBalanceService service;

    // 通过构造器注入业务服务及所需的 Web 辅助组件。
    // Inject the business service and required web helpers through the constructor.
    public EmployeeTrainingBalanceController(EmployeeTrainingBalanceService service) {
        this.service = service;
    }

    // 查看本人的培训资金和天数余额。
    // View the current employee's money and day balances.
    @GetMapping("/me")
    public EmployeeTrainingBalanceResponse getMyBalance() {
        return EmployeeTrainingBalanceResponse.from(service.getMyBalance());
    }

    // 按权限查询指定员工余额。
    // View an employee balance after service authorization.
    @GetMapping("/{employeeId}")
    public EmployeeTrainingBalanceResponse getBalance(@PathVariable @Positive Long employeeId) {
        return EmployeeTrainingBalanceResponse.from(service.getBalanceByEmployee(employeeId));
    }

    // 管理员首次初始化员工余额，不重复分配。
    // Let an admin initialize a balance once without allocating it twice.
    @PostMapping("/{employeeId}")
    public ResponseEntity<EmployeeTrainingBalanceResponse> initializeBalance(@PathVariable @Positive Long employeeId) {
        EmployeeTrainingBalanceResponse response = EmployeeTrainingBalanceResponse.from(service.initializeBalance(employeeId));
        return ResponseEntity.created(URI.create("/api/training-balances/" + response.employeeId())).body(response);
    }

    // 管理员明确调整员工当前余额。
    // Let an admin explicitly adjust the current balance.
    @PutMapping("/{employeeId}")
    public EmployeeTrainingBalanceResponse updateBalance(@PathVariable @Positive Long employeeId, @Valid @RequestBody UpdateTrainingBalanceRequest request) {
        return EmployeeTrainingBalanceResponse.from(service.updateBalance(employeeId, request.remainingBalance(), request.remainingDays()));
    }

}
