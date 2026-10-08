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
import sg.edu.nus.iss.cats.entity.CourseApplication;
import sg.edu.nus.iss.cats.service.model.TeamApplicationRecord;

// 接收 HTTP 请求，调用 Service，并返回 DTO；业务权限和事务由 Service 负责。
// Accept HTTP requests, delegate to the service and return DTOs; the service owns permissions and transactions.
@RestController
@RequestMapping("/api/course-applications")
public class CourseApplicationController {
    private final CourseApplicationService service;

    // 通过构造器注入业务服务及所需的 Web 辅助组件。
    // Inject the business service and required web helpers through the constructor.
    public CourseApplicationController(CourseApplicationService service) {
        this.service = service;
    }

    // 全公司申请只读列表仅允许 Admin 入口，避免浏览器缓存员工申请资料。
    // Restrict the organisation-wide read-only list to Admin and prevent caching employee application data.
    @GetMapping("")
    public ResponseEntity<List<CourseApplicationResponse>> getAllApplications() {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .body(CourseApplicationResponse.fromList(service.getAllApplications()));
    }

    // 仅查询会话本人奖励并禁止缓存，退出或切换账号后不会复用旧数据。
    // Read session-owned rewards only and disable caching to avoid reuse after logout or account changes.
    @GetMapping("/me/earned-lightning")
    public ResponseEntity<EarnedLightningResponse> getMyEarnedLightning() {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .body(new EarnedLightningResponse(service.getMyEarnedLightning()));
    }

    // 查询当前员工自己的申请。
    // List the current employee's applications.
    @GetMapping("/me")
    public List<CourseApplicationResponse> getMyApplications() {
        return CourseApplicationResponse.fromList(service.getMyApplications());
    }

    // 当前员工的申请与完成记录共用只读列表接口。
    // Share a read-only personal listing for applications and completed training records.
    @GetMapping("/me/records")
    public PersonalApplicationsResponse getMyApplicationRecords() {
        return new PersonalApplicationsResponse(service.getMyApplicationRecords());
    }

    // 按课程开始年份查询本人历史记录。
    // List personal history by the course start year.
    @GetMapping("/me/history")
    public List<CourseApplicationResponse> getMyHistory(@RequestParam @Min(1) @Max(9999) int year) {
        return CourseApplicationResponse.fromList(service.getMyCourseHistory(year));
    }

    // 按权限查询指定员工的年度历史。
    // Read an employee's yearly history after authorization.
    @GetMapping("/employees/{employeeId}/history")
    public List<CourseApplicationResponse> getEmployeeHistory(@PathVariable @Positive Long employeeId, @RequestParam @Min(1) @Max(9999) int year) {
        return CourseApplicationResponse.fromList(service.getEmployeeCourseHistory(employeeId, year));
    }

    // 经理按员工分组查看团队申请；省略 status 表示全部状态。
    // Let a manager view applications grouped by employee; omit status to include all states.
    @GetMapping("/team")
    public Map<Long, List<CourseApplicationResponse>> getTeamApplications(@RequestParam(required = false) ApplicationStatus status) {
        Map<Long, List<CourseApplicationResponse>> responses = new LinkedHashMap<>();
        for (Map.Entry<Long, List<CourseApplication>> entry : service.getTeamApplications(status).entrySet()) {
            responses.put(entry.getKey(), CourseApplicationResponse.fromList(entry.getValue()));
        }
        return responses;
    }

    // 直属团队列表返回必要的展示详情，当前经理由会话确定；浏览器不缓存审批资料。
    // Return required direct-team display details for the session's manager and prevent browser caching of review data.
    @GetMapping("/team/records")
    public ResponseEntity<List<TeamApplicationRecord>> getTeamApplicationRecords() {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(service.getTeamApplicationRecords());
    }

    // 查询一条申请的详情。
    // Read an application after service authorization.
    @GetMapping("/{applicationId}")
    public CourseApplicationResponse getApplication(@PathVariable @Positive Long applicationId) {
        return CourseApplicationResponse.from(service.getApplicationById(applicationId));
    }

    // 经理查看与该申请时间重叠的已批准团队申请。
    // Let a manager view approved team applications overlapping this request.
    @GetMapping("/{applicationId}/team-overlaps")
    public List<CourseApplicationResponse> getTeamOverlaps(@PathVariable @Positive Long applicationId) {
        return CourseApplicationResponse.fromList(service.getApprovedTeamApplicationsOverlapping(applicationId));
    }

    // 提交本人课程申请；预占资金和天数由 Service 在事务内处理。
    // Submit a personal application; the service reserves money and days in a transaction.
    @PostMapping("")
    public ResponseEntity<CourseApplicationResponse> submitApplication(@Valid @RequestBody SubmitCourseApplicationRequest request) {
        CourseApplicationResponse response = CourseApplicationResponse.from(service.submitApplication(request.batchId(), request.justification(), request.dissemination()));
        return ResponseEntity.created(URI.create("/api/course-applications/" + response.applicationId())).body(response);
    }

    // 更新待审批申请的理由并检查版本号。
    // Update a pending justification with a version check.
    @PutMapping("/{applicationId}")
    public CourseApplicationResponse updateApplication(@PathVariable @Positive Long applicationId, @Valid @RequestBody UpdateCourseApplicationRequest request) {
        return CourseApplicationResponse.from(service.updateApplication(applicationId, request.justification(), request.dissemination(), request.expectedVersion()));
    }

    // 直属经理批准申请；调用者身份不来自请求体。
    // Let the direct manager approve; caller identity never comes from the request body.
    @PostMapping("/{applicationId}/approve")
    public CourseApplicationResponse approveApplication(@PathVariable @Positive Long applicationId, @Valid @RequestBody ReviewApplicationRequest request) {
        return CourseApplicationResponse.from(service.approveApplication(applicationId, request.reviewComment(), request.expectedVersion()));
    }

    // 直属经理拒绝申请并由 Service 返还原额度。
    // Let the direct manager reject a request and let the service restore its allowance.
    @PostMapping("/{applicationId}/reject")
    public CourseApplicationResponse rejectApplication(@PathVariable @Positive Long applicationId, @Valid @RequestBody ReviewApplicationRequest request) {
        return CourseApplicationResponse.from(service.rejectApplication(applicationId, request.reviewComment(), request.expectedVersion()));
    }

    // 申请人撤回待审批申请，保留记录。
    // Let the owner withdraw a pending application while retaining the record.
    @PostMapping("/{applicationId}/withdraw")
    public CourseApplicationResponse withdrawApplication(@PathVariable @Positive Long applicationId, @Valid @RequestBody ApplicationVersionRequest request) {
        return CourseApplicationResponse.from(service.withdrawApplication(applicationId, request.expectedVersion()));
    }

    // 申请人取消待审批或已批准申请。
    // Let the owner cancel a pending or approved application.
    @PostMapping("/{applicationId}/cancel")
    public CourseApplicationResponse cancelApplication(@PathVariable @Positive Long applicationId, @Valid @RequestBody ApplicationVersionRequest request) {
        return CourseApplicationResponse.from(service.cancelApplication(applicationId, request.expectedVersion()));
    }

    // 申请人提交心得并完成课程申请。
    // Let the owner submit feedback and complete the application.
    @PostMapping("/{applicationId}/complete")
    public CourseApplicationResponse completeApplication(@PathVariable @Positive Long applicationId, @Valid @RequestBody CompleteCourseApplicationRequest request) {
        return CourseApplicationResponse.from(service.completeApplication(applicationId, request.experienceComments(), request.satisfactionRating().intValueExact(), request.expectedVersion()));
    }

}
