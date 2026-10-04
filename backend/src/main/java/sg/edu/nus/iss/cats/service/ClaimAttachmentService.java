package sg.edu.nus.iss.cats.service;

import java.util.List;
import java.util.Set;
import java.math.BigDecimal;
import java.time.*;
import sg.edu.nus.iss.cats.entity.*;
import sg.edu.nus.iss.cats.service.model.*;

public interface ClaimAttachmentService {

    // 申请人为自己待审批的报销补充附件；先检查归属和状态，再保存文件及数据库中的附件信息。
    // Let the owner add evidence to a pending claim; check ownership and status before storing the file and its database metadata.
    ClaimAttachment uploadAttachment(Long claimId, AttachmentUpload upload);
    // 检查报销查看权限后，返回该报销的附件信息列表，按上传时间排序，不加载文件内容。
    // Check claim viewing permission and return attachment metadata ordered by upload time without loading file contents.
    List<ClaimAttachment> getAttachments(Long claimId);
    // 检查关联报销的查看权限后，按存储标识读取附件，返回文件名、格式和二进制内容。
    // Check permission to view the associated claim, read its attachment by storage key and return the name, MIME type and bytes.
    AttachmentDownload downloadAttachment(Long attachmentId);
}
