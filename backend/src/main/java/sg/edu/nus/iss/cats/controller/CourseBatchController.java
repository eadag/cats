package sg.edu.nus.iss.cats.controller;

import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.net.URI;
import java.time.*;
import java.util.*;
import org.springframework.http.*;
import org.springframework.web.bind.annotation.*;
import sg.edu.nus.iss.cats.service.*;
import sg.edu.nus.iss.cats.entity.CourseBatch;
import sg.edu.nus.iss.cats.dto.request.*;
import sg.edu.nus.iss.cats.dto.response.*;
import sg.edu.nus.iss.cats.enums.*;

// 接收 HTTP 请求，调用 Service，并返回 DTO；业务权限和事务由 Service 负责。
// Accept HTTP requests, delegate to the service and return DTOs; the service owns permissions and transactions.
@RestController
@RequestMapping("/api")
public class CourseBatchController {
    private final CourseBatchService service;

    // 通过构造器注入业务服务及所需的 Web 辅助组件。
    // Inject the business service and required web helpers through the constructor.
    public CourseBatchController(CourseBatchService service) {
        this.service = service;
    }

    // 查询批次详情。
    // Read batch details.
    @GetMapping("/course-batches/{batchId}")
    public CourseBatchResponse getBatch(@PathVariable @Positive Long batchId) {
        return toResponse(service.getCourseBatchById(batchId));
    }

    // 默认列出课程开放批次；管理员可查询全部状态。
    // List open course batches by default; admins may include every status.
    @GetMapping("/courses/{courseId}/batches")
    public List<CourseBatchResponse> getBatches(@PathVariable @Positive Long courseId, @RequestParam(defaultValue = "false") boolean includeClosed) {
        if (includeClosed) {
            return toResponses(service.getBatchByCourse(courseId));
        }
        return toResponses(service.getOpenBatchesByCourse(courseId));
    }

    // 管理员为课程创建批次，初始状态由业务层设为 OPEN。
    // Let an admin create a course batch; the business layer sets its initial status to OPEN.
    @PostMapping("/courses/{courseId}/batches")
    public ResponseEntity<CourseBatchResponse> createBatch(@PathVariable @Positive Long courseId, @Valid @RequestBody CourseBatchRequest request) {
        CourseBatchResponse response = toResponse(service.createBatch(courseId, request.startDate(), request.startTime(), request.duration(), request.courseFee(), request.batchSize()));
        return ResponseEntity.created(URI.create("/api/course-batches/" + response.batchId())).body(response);
    }

    // 管理员修改批次安排和人数上限；历史记录保护及容量下限由 Service 检查。
    // Let an admin edit a batch schedule and capacity; the service checks history and occupied seats.
    @PutMapping("/course-batches/{batchId}")
    public CourseBatchResponse updateBatch(@PathVariable @Positive Long batchId, @Valid @RequestBody CourseBatchRequest request) {
        return toResponse(service.updateBatch(batchId, request.startDate(), request.startTime(), request.duration(), request.courseFee(), request.batchSize()));
    }

    // 管理员开放批次申请。
    // Let an admin open registration.
    @PostMapping("/course-batches/{batchId}/open")
    public ResponseEntity<Void> openRegistration(@PathVariable @Positive Long batchId) {
        service.openRegistration(batchId);
        return ResponseEntity.noContent().build();
    }

    // 管理员关闭批次申请。
    // Let an admin close registration.
    @PostMapping("/course-batches/{batchId}/close")
    public ResponseEntity<Void> closeRegistration(@PathVariable @Positive Long batchId) {
        service.closeRegistration(batchId);
        return ResponseEntity.noContent().build();
    }

    // 管理员取消批次，关联申请及退款由 Service 协调。
    // Let an admin cancel a batch; the service coordinates applications and refunds.
    @PostMapping("/course-batches/{batchId}/cancel")
    public ResponseEntity<Void> cancelBatch(@PathVariable @Positive Long batchId) {
        service.cancelBatch(batchId);
        return ResponseEntity.noContent().build();
    }

    // 响应包含实际培训天数，计算和数据访问仍由 Service 负责。
    // Include actual training days while leaving calculation and data access to the service.
    private CourseBatchResponse toResponse(CourseBatch batch) {
        return CourseBatchResponse.from(batch, service.getTrainingDays(batch.getBatchId()), service.getEnrolledCount(batch.getBatchId()));
    }

    // 使用普通循环转换批次列表，不在 Controller 中计算工作日。
    // Map batches with a regular loop without calculating working days in the controller.
    private List<CourseBatchResponse> toResponses(List<CourseBatch> items) {
        List<CourseBatchResponse> responses = new ArrayList<>();
        for (CourseBatch batch : items) responses.add(toResponse(batch));
        return responses;
    }
}
