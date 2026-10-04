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
import java.nio.charset.StandardCharsets;
import sg.edu.nus.iss.cats.service.model.AttachmentDownload;

// 接收 HTTP 请求，调用 Service，并返回 DTO；业务权限和事务由 Service 负责。
// Accept HTTP requests, delegate to the service and return DTOs; the service owns permissions and transactions.
@RestController
@RequestMapping("/api")
public class ClaimAttachmentController {
    private final ClaimAttachmentService service;
    private final AttachmentRequestReader attachmentReader;

    // 通过构造器注入业务服务及所需的 Web 辅助组件。
    // Inject the business service and required web helpers through the constructor.
    public ClaimAttachmentController(ClaimAttachmentService service, AttachmentRequestReader attachmentReader) {
        this.service = service;
        this.attachmentReader = attachmentReader;
    }

    // 按报销查看权限返回附件元数据，不暴露存储标识。
    // Return authorized attachment metadata without exposing storage keys.
    @GetMapping("/course-fee-claims/{claimId}/attachments")
    public List<ClaimAttachmentResponse> getAttachments(@PathVariable @Positive Long claimId) {
        return ClaimAttachmentResponse.fromList(service.getAttachments(claimId));
    }

    // 为本人待审批的报销补充文件；type 为附件类型，file 为文件部分。
    // Add a file to the owner's pending claim using the type parameter and file part.
    @PostMapping(value = "/course-fee-claims/{claimId}/attachments", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<ClaimAttachmentResponse> uploadAttachment(@PathVariable @Positive Long claimId, @RequestParam AttachmentType type, @RequestPart("file") MultipartFile file) {
        ClaimAttachmentResponse response = ClaimAttachmentResponse.from(
            service.uploadAttachment(claimId, attachmentReader.read(file, type)));
        return ResponseEntity.created(URI.create("/api/claim-attachments/" + response.attachmentId() + "/download")).body(response);
    }

    // 检查附件查看权限后下载文件，使用附件响应头，禁止 MIME 嗅探和缓存。
    // Download an authorized file as an attachment with MIME sniffing and caching disabled.
    @GetMapping("/claim-attachments/{attachmentId}/download")
    public ResponseEntity<byte[]> downloadAttachment(@PathVariable @Positive Long attachmentId) {
        AttachmentDownload download = service.downloadAttachment(attachmentId);
        return ResponseEntity.ok()
            .contentType(MediaType.parseMediaType(download.mimeType()))
            .header(HttpHeaders.CONTENT_DISPOSITION, ContentDisposition.attachment()
                .filename(download.fileName(), StandardCharsets.UTF_8).build().toString())
            .header("X-Content-Type-Options", "nosniff")
            .cacheControl(CacheControl.noStore())
            .body(download.content());
    }

}
