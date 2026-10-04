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
@RequestMapping("/api/designations")
public class DesignationController {
    private final DesignationService service;

    // 通过构造器注入业务服务及所需的 Web 辅助组件。
    // Inject the business service and required web helpers through the constructor.
    public DesignationController(DesignationService service) {
        this.service = service;
    }

    // 管理员查询所有职位分类。
    // Let an admin list designations.
    @GetMapping("")
    public List<DesignationResponse> getAllDesignations() {
        return DesignationResponse.fromList(service.getAllDesignations());
    }

    // 管理员查看一个职位分类。
    // Let an admin view a designation.
    @GetMapping("/{designationId}")
    public DesignationResponse getDesignation(@PathVariable @Positive Long designationId) {
        return DesignationResponse.from(service.getDesignationById(designationId));
    }

    // 管理员创建职位分类及默认额度。
    // Let an admin create a designation and default entitlements.
    @PostMapping("")
    public ResponseEntity<DesignationResponse> createDesignation(@Valid @RequestBody DesignationRequest request) {
        DesignationResponse response = DesignationResponse.from(service.createDesignation(request.designationName(), request.annualEntitledBudget(), request.annualEntitledDays()));
        return ResponseEntity.created(URI.create("/api/designations/" + response.designationId())).body(response);
    }

    // 管理员更新职位分类；不重置既有余额。
    // Let an admin update a designation without resetting existing balances.
    @PutMapping("/{designationId}")
    public DesignationResponse updateDesignation(@PathVariable @Positive Long designationId, @Valid @RequestBody DesignationRequest request) {
        return DesignationResponse.from(service.updateDesignation(designationId, request.designationName(), request.annualEntitledBudget(), request.annualEntitledDays()));
    }

}
