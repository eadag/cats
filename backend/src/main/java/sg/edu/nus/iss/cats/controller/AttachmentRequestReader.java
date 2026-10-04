package sg.edu.nus.iss.cats.controller;

import java.io.IOException;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import org.springframework.web.multipart.MaxUploadSizeExceededException;
import org.springframework.web.multipart.MultipartFile;
import sg.edu.nus.iss.cats.enums.AttachmentType;
import sg.edu.nus.iss.cats.service.model.AttachmentUpload;

// 将 HTTP 文件部分转换成 Service 接受的数据，不负责审批、文件落盘或数据库写入。
// Adapt HTTP file parts to service input without approving claims or writing files or database records.
@Component
public class AttachmentRequestReader {
    private final long maxFileBytes;

    // 使用与附件存储相同的单文件大小上限。
    // Use the same per-file limit as attachment storage.
    public AttachmentRequestReader(@Value("${cats.storage.max-file-bytes:10485760}") long maxFileBytes) {
        if (maxFileBytes <= 0) {
            throw new IllegalArgumentException("File size limit must be positive");
        }
        this.maxFileBytes = maxFileBytes;
    }

    // 读取前检查文件大小，再封装原文件名、MIME 和内容；Service 继续校验文件头和业务规则。
    // Check size before reading, then package the name, MIME type and bytes for service validation.
    public AttachmentUpload read(MultipartFile file, AttachmentType type) {
        if (file == null || file.isEmpty()) {
            throw new IllegalArgumentException("An attachment must not be empty");
        }
        if (file.getSize() > maxFileBytes) {
            throw new MaxUploadSizeExceededException(maxFileBytes);
        }
        try {
            return new AttachmentUpload(type, file.getOriginalFilename(), file.getContentType(), file.getBytes());
        } catch (IOException error) {
            throw new IllegalArgumentException("Could not read the uploaded file", error);
        }
    }
}
