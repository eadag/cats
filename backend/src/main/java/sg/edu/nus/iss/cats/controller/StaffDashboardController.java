package sg.edu.nus.iss.cats.controller;

import org.springframework.web.bind.annotation.*;
import sg.edu.nus.iss.cats.dto.response.StaffDashboardResponse;
import sg.edu.nus.iss.cats.service.StaffDashboardService;

@RestController
@RequestMapping("/api/staff/dashboard")
public class StaffDashboardController {
    private final StaffDashboardService service;

    // 注入首页业务服务，权限和个人数据查询由服务层负责。
    // Inject the home service, which owns authorization and personal-data queries.
    public StaffDashboardController(StaffDashboardService service) {
        this.service = service;
    }

    // 返回当前 Staff 或 Manager 在 Staff 工作区中的个人首页。
    // Return the current Staff or Manager's personal home in the Staff workspace.
    @GetMapping
    public StaffDashboardResponse getMyDashboard() {
        return StaffDashboardResponse.from(service.getMyDashboard());
    }
}
