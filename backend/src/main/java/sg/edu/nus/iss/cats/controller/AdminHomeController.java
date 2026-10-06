package sg.edu.nus.iss.cats.controller;

import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import sg.edu.nus.iss.cats.service.AdminHomeService;
import sg.edu.nus.iss.cats.service.model.AdminHome;

@RestController
@RequestMapping("/api/admin/home")
public class AdminHomeController {
    private final AdminHomeService service;

    // 注入管理首页服务，权限校验和数据汇总由 Service 完成。
    // Inject the home service, which checks access and aggregates data.
    public AdminHomeController(AdminHomeService service) { this.service = service; }

    // 不接收前端提供的管理员身份，并禁止缓存组织内的余额数据。
    // Do not accept a browser-supplied admin identity and prevent caching organisational balances.
    @GetMapping
    public ResponseEntity<AdminHome> getHome() {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(service.getHome());
    }
}
