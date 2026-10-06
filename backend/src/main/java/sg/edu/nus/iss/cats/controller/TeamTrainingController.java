package sg.edu.nus.iss.cats.controller;

import jakarta.validation.constraints.Positive;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import sg.edu.nus.iss.cats.service.TeamTrainingService;
import sg.edu.nus.iss.cats.service.model.TeamTraining;

@RestController
@RequestMapping("/api/team-training")
public class TeamTrainingController {
    private final TeamTrainingService service;

    // 注入团队查询服务，由 Service 校验经理身份和直属关系。
    // Inject the team reader; the service verifies manager identity and reporting scope.
    public TeamTrainingController(TeamTrainingService service) { this.service = service; }

    // 只读员工汇总，不接受前端指定的经理身份，不缓存个人余额。
    // Return read-only member summaries without a browser-supplied manager identity or cached personal balances.
    @GetMapping
    public ResponseEntity<TeamTraining> getTeam() {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(service.getTeam());
    }

    // 读取直属员工的培训详情，员工 ID 本身不授予访问权限。
    // Read direct-report training details; the employee ID alone never grants access.
    @GetMapping("/{employeeId}")
    public ResponseEntity<TeamTraining.Detail> getEmployeeTraining(@PathVariable @Positive Long employeeId) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(service.getEmployeeTraining(employeeId));
    }
}
