package sg.edu.nus.iss.cats.controller;

import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import sg.edu.nus.iss.cats.service.ManagerDashboardService;
import sg.edu.nus.iss.cats.service.model.ManagerDashboard;

@RestController
@RequestMapping("/api/manager/dashboard")
public class ManagerDashboardController {
    private final ManagerDashboardService service;

    // 注入首页服务；身份与直属关系由服务层校验。
    // Inject the dashboard service, which verifies identity and direct reporting relationships.
    public ManagerDashboardController(ManagerDashboardService service) {
        this.service = service;
    }

    // 沿用前端现有响应结构，禁止缓存包含团队资料的首页响应。
    // Match the existing frontend contract and prevent caching responses containing team data.
    @GetMapping
    public ResponseEntity<ManagerDashboard> getDashboard() {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(service.getDashboard());
    }
}
