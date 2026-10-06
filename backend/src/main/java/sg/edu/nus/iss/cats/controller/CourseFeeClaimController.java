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
import org.springframework.web.multipart.MultipartFile;
import sg.edu.nus.iss.cats.service.model.AttachmentUpload;

// 接收 HTTP 请求，调用 Service，并返回 DTO；业务权限和事务由 Service 负责。
// Accept HTTP requests, delegate to the service and return DTOs; the service owns permissions and transactions.
@RestController
@RequestMapping("/api/course-fee-claims")
public class CourseFeeClaimController {
    private final CourseFeeClaimService service;
    private final AttachmentRequestReader attachmentReader;

    // 通过构造器注入业务服务及所需的 Web 辅助组件。
    // Inject the business service and required web helpers through the constructor.
    public CourseFeeClaimController(CourseFeeClaimService service, AttachmentRequestReader attachmentReader) {
        this.service = service;
        this.attachmentReader = attachmentReader;
    }

    // 查询本人的报销记录。
    // List the current employee's claims.
    @GetMapping("/me")
    public List<CourseFeeClaimResponse> getMyClaims() {
        return CourseFeeClaimResponse.fromList(service.getMyClaims());
    }

    // 经理查询直属员工报销，支持状态筛选。
    // Let a manager list direct reports' claims with an optional status filter.
    @GetMapping("/team")
    public List<CourseFeeClaimResponse> getTeamClaims(@RequestParam(required = false) ClaimStatus status) {
        return CourseFeeClaimResponse.fromList(service.getTeamClaims(status));
    }

    // 管理员查询全部报销以登记付款。
    // Let an admin list all claims for payment registration.
    @GetMapping("")
    public List<CourseFeeClaimResponse> getAllClaims() {
        return CourseFeeClaimResponse.fromList(service.getAllClaims());
    }

    // 按权限查询报销详情。
    // Read claim details after service authorization.
    @GetMapping("/{claimId}")
    public CourseFeeClaimResponse getClaim(@PathVariable @Positive Long claimId) {
        return CourseFeeClaimResponse.from(service.getClaimById(claimId));
    }

    // 以 multipart 提交报销；claim 部分使用 application/json，另附 receipt 和 certificate 文件。
    // Submit multipart data with an application/json claim part plus receipt and certificate files.
    @PostMapping(consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<CourseFeeClaimResponse> submitClaim(@Valid @RequestPart("claim") SubmitCourseFeeClaimRequest request,
            @RequestPart("receipt") MultipartFile receipt, @RequestPart("certificate") MultipartFile certificate) {
        List<AttachmentUpload> uploads = new ArrayList<>();
        uploads.add(attachmentReader.read(receipt, AttachmentType.RECEIPT));
        uploads.add(attachmentReader.read(certificate, AttachmentType.COMPLETION_CERTIFICATE));
        CourseFeeClaimResponse response = CourseFeeClaimResponse.from(service.submitClaim(
            request.applicationId(), request.claimAmount(), request.personallyPaid(), uploads));
        return ResponseEntity.created(URI.create("/api/course-fee-claims/" + response.claimId())).body(response);
    }

    // 编辑待审批报销；新的 receipt 和 certificate 均可省略以保留原附件。
    // Edit a pending claim; omit receipt or certificate to retain its existing evidence.
    @PutMapping(value = "/{claimId}", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public CourseFeeClaimResponse updateClaim(@PathVariable @Positive Long claimId,
            @Valid @RequestPart("claim") UpdateCourseFeeClaimRequest request,
            @RequestPart(value = "receipt", required = false) MultipartFile receipt,
            @RequestPart(value = "certificate", required = false) MultipartFile certificate) {
        List<AttachmentUpload> uploads = new ArrayList<>();
        if (receipt != null) uploads.add(attachmentReader.read(receipt, AttachmentType.RECEIPT));
        if (certificate != null) uploads.add(attachmentReader.read(certificate, AttachmentType.COMPLETION_CERTIFICATE));
        return CourseFeeClaimResponse.from(service.updateClaim(claimId, request.claimAmount(), request.expectedVersion(), uploads));
    }

    // 保留撤回记录，返回更新后的状态和版本。
    // Retain the withdrawn record and return its updated state and version.
    @PostMapping("/{claimId}/withdraw")
    public CourseFeeClaimResponse withdrawClaim(@PathVariable @Positive Long claimId,
            @Valid @RequestBody WithdrawCourseFeeClaimRequest request) {
        return CourseFeeClaimResponse.from(service.withdrawClaim(claimId, request.expectedVersion()));
    }

    // 直属经理批准报销，尚不登记支付。
    // Let the direct manager approve a claim without recording payment.
    @PostMapping("/{claimId}/approve")
    public CourseFeeClaimResponse approveClaim(@PathVariable @Positive Long claimId, @Valid @RequestBody ReviewClaimRequest request) {
        return CourseFeeClaimResponse.from(service.approveClaim(claimId, request.reviewComment(), request.expectedVersion()));
    }

    // 直属经理填写原因并拒绝报销。
    // Let the direct manager reject a claim with a reason.
    @PostMapping("/{claimId}/reject")
    public CourseFeeClaimResponse rejectClaim(@PathVariable @Positive Long claimId, @Valid @RequestBody ReviewClaimRequest request) {
        return CourseFeeClaimResponse.from(service.rejectClaim(claimId, request.reviewComment(), request.expectedVersion()));
    }

    // 管理员登记实际付款；Service 处理差价返还和重复付款检查。
    // Let an admin record payment; the service handles difference refunds and duplicate-payment checks.
    @PostMapping("/{claimId}/reimburse")
    public CourseFeeClaimResponse markReimbursed(@PathVariable @Positive Long claimId, @Valid @RequestBody RecordReimbursementRequest request) {
        return CourseFeeClaimResponse.from(service.markReimbursed(claimId, request.paymentTime()));
    }

}
