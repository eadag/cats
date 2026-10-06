package sg.edu.nus.iss.cats.service.storage;

import java.io.IOException;
import java.nio.file.*;
import java.util.UUID;
import java.util.Locale;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import sg.edu.nus.iss.cats.service.model.AttachmentUpload;
import sg.edu.nus.iss.cats.service.support.ServiceChecks;

@Component
public class LocalAttachmentStorage implements AttachmentStorage {
    private final Path root;
    private final long maxBytes;

    // 从配置接收本地存储目录和文件大小上限；规范化为绝对路径，并要求大小上限大于零。
    // Receive the configured local directory and file-size limit; normalize the directory to an absolute path and require a positive limit.
    public LocalAttachmentStorage(@Value("${cats.storage.location:./storage/claims}") String location,
            @Value("${cats.storage.max-file-bytes:10485760}") long maxBytes) {
        root = Path.of(location).toAbsolutePath().normalize();
        if (maxBytes <= 0) throw new IllegalArgumentException("File size limit must be positive");
        this.maxBytes = maxBytes;
    }

    // 在有效事务中校验并保存附件，用随机 UUID 命名后返回存储标识；写入失败或数据库事务回滚时清理新文件。
    // Validate and store an attachment within an active transaction under a random UUID key; clean up the new file on write failure or database rollback.
    @Override
    public String store(AttachmentUpload upload) {
        if (!TransactionSynchronizationManager.isActualTransactionActive())
            throw new IllegalStateException("File writes require a transaction");
        validate(upload);
        final Path file = root.resolve(UUID.randomUUID().toString());
        try {
            Files.createDirectories(root);
            Files.write(file, upload.content(), StandardOpenOption.CREATE_NEW);
        } catch (IOException error) {
            try { Files.deleteIfExists(file); } catch (IOException cleanup) { error.addSuppressed(cleanup); }
            throw new IllegalStateException("Could not store the attachment", error);
        }
        // 注册事务结束回调；数据库回滚时删除本次新写入的文件。
        // Remove a newly written file if the database transaction rolls back.
        TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
            // 事务结束回调：提交成功则保留附件，否则删除本次新建文件；清理失败时记录日志。
            // After transaction completion, retain the attachment on commit or delete the newly created file otherwise, logging cleanup failures.
            @Override
            public void afterCompletion(int status) {
                if (status != STATUS_COMMITTED) {
                    try { Files.deleteIfExists(file); }
                    catch (IOException error) {
                        System.getLogger(LocalAttachmentStorage.class.getName()).log(System.Logger.Level.ERROR,
                                "Could not clean up rolled-back attachment " + file.getFileName(), error);
                    }
                }
            }
        });
        return file.getFileName().toString();
    }

    // 推迟旧文件删除到事务提交之后，回滚时仍能读取原附件。
    // Defer old-file deletion until commit so the original evidence remains readable after rollback.
    @Override
    public void deleteAfterCommit(String storageKey) {
        if (!TransactionSynchronizationManager.isActualTransactionActive()) throw new IllegalStateException("File deletion requires a transaction");
        if (storageKey == null || !storageKey.matches("[0-9a-fA-F-]{36}")) throw new IllegalArgumentException("Invalid storage key");
        final Path file = root.resolve(storageKey).normalize();
        if (!file.getParent().equals(root) || Files.isSymbolicLink(file)) throw new IllegalArgumentException("Invalid attachment path");
        TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
            // 删除失败只记录日志，已经成功保存的报销不会被误报为失败。
            // Log cleanup failures without reporting a successfully saved claim as failed.
            @Override
            public void afterCommit() {
                try { Files.deleteIfExists(file); }
                catch (IOException error) {
                    System.getLogger(LocalAttachmentStorage.class.getName()).log(System.Logger.Level.ERROR, "Could not remove replaced attachment " + file.getFileName(), error);
                }
            }
        });
    }

    // 校验存储标识及路径，拒绝符号链接和过大文件，再读取字节内容；文件不可用时抛出异常。
    // Validate the key and path, reject symbolic links and oversized files, then read the bytes or fail if the file is unavailable.
    @Override
    public byte[] read(String storageKey) {
        if (storageKey == null || !storageKey.matches("[0-9a-fA-F-]{36}"))
            throw new IllegalArgumentException("Invalid storage key");
        Path file = root.resolve(storageKey).normalize();
        if (!file.getParent().equals(root) || Files.isSymbolicLink(file))
            throw new IllegalArgumentException("Invalid attachment path");
        try {
            if (Files.size(file) > maxBytes) throw new IllegalStateException("Attachment exceeds the file size limit");
            return Files.readAllBytes(file);
        } catch (IOException error) {
            throw new IllegalStateException("Attachment file is unavailable", error);
        }
    }

    // 检查附件类型、文件名、大小和 MIME 格式；仅接受文件头与声明格式一致的 PDF、PNG、JPEG，不负责业务审批。
    // Validate attachment type, filename, size and MIME type; accept only PDF, PNG or JPEG with matching headers, without making business approval decisions.
    private void validate(AttachmentUpload upload) {
        if (upload == null || upload.type() == null) throw new IllegalArgumentException("Attachment type is required");
        String name = ServiceChecks.text(upload.fileName(), "File name", 255);
        if (name.contains("/") || name.contains("\\") || name.contains("\r") || name.contains("\n"))
            throw new IllegalArgumentException("File name must not contain a path or line break");
        byte[] bytes = upload.content();
        if (bytes.length == 0 || bytes.length > maxBytes) throw new IllegalArgumentException("Invalid attachment size");
        String mime = ServiceChecks.text(upload.mimeType(), "MIME type", 100).toLowerCase(Locale.ROOT);
        boolean valid = false;
        if ("application/pdf".equals(mime))
            valid = bytes.length >= 5 && bytes[0] == '%' && bytes[1] == 'P' && bytes[2] == 'D' && bytes[3] == 'F' && bytes[4] == '-';
        if ("image/png".equals(mime))
            valid = bytes.length >= 8 && (bytes[0] & 255) == 137 && bytes[1] == 80 && bytes[2] == 78
                && bytes[3] == 71 && bytes[4] == 13 && bytes[5] == 10 && bytes[6] == 26 && bytes[7] == 10;
        if ("image/jpeg".equals(mime))
            valid = bytes.length >= 3 && (bytes[0] & 255) == 255 && (bytes[1] & 255) == 216 && (bytes[2] & 255) == 255;
        if (!valid) throw new IllegalArgumentException("Only PDF, PNG and JPEG files with matching headers are accepted");
    }
}
