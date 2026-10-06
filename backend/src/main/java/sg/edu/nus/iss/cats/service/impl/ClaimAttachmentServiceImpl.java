package sg.edu.nus.iss.cats.service.impl;

import java.util.*;
import java.math.BigDecimal;
import java.time.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import jakarta.persistence.EntityNotFoundException;
import sg.edu.nus.iss.cats.entity.*;
import sg.edu.nus.iss.cats.enums.*;
import sg.edu.nus.iss.cats.repository.*;
import sg.edu.nus.iss.cats.service.*;
import sg.edu.nus.iss.cats.service.support.*;
import sg.edu.nus.iss.cats.service.storage.AttachmentStorage;
import sg.edu.nus.iss.cats.service.model.*;

@Service
@Transactional(readOnly = true)
public class ClaimAttachmentServiceImpl implements ClaimAttachmentService {
    @jakarta.persistence.PersistenceContext
    private jakarta.persistence.EntityManager entityManager;
    private final ClaimAttachmentRepository attachments;
    private final CourseFeeClaimRepository claims;
    private final AttachmentStorage storage;
    private final ServiceAccess access;

    // 通过构造器接收并保存所需的 Repository 或辅助组件，供附件归属检查及文件读写使用；依赖由 Spring 注入。
    // Receive and retain the repositories or helpers needed for attachment ownership checks and file operations; Spring supplies these dependencies.
    public ClaimAttachmentServiceImpl(ClaimAttachmentRepository attachments, CourseFeeClaimRepository claims, AttachmentStorage storage, ServiceAccess access) {
        this.attachments = attachments;
        this.claims = claims;
        this.storage = storage;
        this.access = access;
    }

    // 申请人为自己待审批的报销补充附件；先检查归属和状态，再保存文件及数据库中的附件信息。
    // Let the owner add evidence to a pending claim; check ownership and status before storing the file and its database metadata.
    @Override
    @Transactional
    public ClaimAttachment uploadAttachment(Long claimId, AttachmentUpload upload) {
        ServiceChecks.id(claimId, "Claim ID");
        CourseFeeClaim claim = ServiceChecks.found(claims.findForUpdate(claimId), "Claim");
        access.owner(access.staff(), claim.getCourseApplication().getTrainingBalance().getEmployee());
        if (!claim.isPending()) throw new IllegalStateException("Only pending claims accept more attachments");
        // 附件属于审批内容，单独补充附件也必须递增父报销版本；事务失败时一起回滚。
        // Evidence is part of review content, so adding evidence must increment the parent claim version in the same transaction.
        entityManager.lock(claim, jakarta.persistence.LockModeType.PESSIMISTIC_FORCE_INCREMENT);
        String key = storage.store(upload);
        return attachments.save(new ClaimAttachment(upload.type(), upload.fileName(), key, upload.mimeType(), claim));
    }
    // 检查报销查看权限后，返回该报销的附件信息列表，按上传时间排序，不加载文件内容。
    // Check claim viewing permission and return attachment metadata ordered by upload time without loading file contents.
    @Override
    public List<ClaimAttachment> getAttachments(Long claimId) {
        ServiceChecks.id(claimId, "Claim ID");
        CourseFeeClaim claim = ServiceChecks.found(claims.findById(claimId), "Claim");
        access.view(claim.getCourseApplication().getTrainingBalance().getEmployee());
        return attachments.findByCourseFeeClaim_ClaimIdOrderByUploadedAtAsc(claimId);
    }
    // 检查关联报销的查看权限后，按存储标识读取附件，返回文件名、格式和二进制内容。
    // Check permission to view the associated claim, read its attachment by storage key and return the name, MIME type and bytes.
    @Override
    public AttachmentDownload downloadAttachment(Long attachmentId) {
        ServiceChecks.id(attachmentId, "Attachment ID");
        ClaimAttachment item = ServiceChecks.found(attachments.findById(attachmentId), "Attachment");
        access.view(item.getCourseFeeClaim().getCourseApplication().getTrainingBalance().getEmployee());
        return new AttachmentDownload(item.getFileName(), item.getMimeType(), storage.read(item.getStorageKey()));
    }

}
