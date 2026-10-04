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
@RequestMapping("/api/roles")
public class RoleController {
    private final RoleService service;

    // 通过构造器注入业务服务及所需的 Web 辅助组件。
    // Inject the business service and required web helpers through the constructor.
    public RoleController(RoleService service) {
        this.service = service;
    }

    // 管理员查询现有角色。
    // Let an admin list existing roles.
    @GetMapping("")
    public List<RoleResponse> getAllRoles() {
        return RoleResponse.fromList(service.getAllRoles());
    }

    // 管理员按字符串 ID 查询角色。
    // Let an admin look up a role by its string ID.
    @GetMapping("/{roleId}")
    public RoleResponse getRole(@PathVariable @NotBlank @Size(max = 255) String roleId) {
        return RoleResponse.from(service.getRoleById(roleId));
    }

}
