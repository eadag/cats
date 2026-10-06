package sg.edu.nus.iss.cats.service;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;
import sg.edu.nus.iss.cats.entity.CourseFeeClaim;
import sg.edu.nus.iss.cats.enums.ClaimStatus;
import sg.edu.nus.iss.cats.service.model.AttachmentUpload;

public interface CourseFeeClaimService {
    // 查询当前员工或经理自己的报销记录，按提交时间倒序返回。
    // Return the current staff member's or manager's reimbursement claims, newest first.
    List<CourseFeeClaim> getMyClaims();
    // 查询一条报销记录；只有申请人本人、直属经理或管理员可以查看。
    // Return one claim after checking that the caller is its owner, their direct manager or an admin.
    CourseFeeClaim getClaimById(Long claimId);
    // 经理查询直属员工的报销记录；status 为 null 时返回所有报销状态的记录。
    // Let a manager list direct reports' claims; a null status includes every claim status.
    List<CourseFeeClaim> getTeamClaims(ClaimStatus status);
    // 仅管理员可查询系统中的全部报销记录，用于支付登记和管理。
    // Let only an admin list all claims for payment registration and administration.
    List<CourseFeeClaim> getAllClaims();
    // 申请人为已完成且由本人支付的收费课程提交一次报销；校验金额及收据、结业证明，并在同一事务中保存记录和附件元数据。
    // Let the owner submit one claim for completed, personally paid training; validate the amount, receipt and certificate and save the claim and attachment metadata in one transaction.
    CourseFeeClaim submitClaim(Long applicationId, BigDecimal amount, boolean personallyPaid, List<AttachmentUpload> attachments);
    // 本人编辑待审批报销；未提供的新附件保留原文件。
    // Edit the owner's pending claim, retaining evidence when no replacement is supplied.
    CourseFeeClaim updateClaim(Long claimId, BigDecimal amount, Integer expectedVersion, List<AttachmentUpload> replacements);
    // 本人撤回待审批报销并保留历史，允许以后重新提交。
    // Withdraw the owner's pending claim and retain history, allowing a later submission.
    CourseFeeClaim withdrawClaim(Long claimId, Integer expectedVersion);
    // 直属经理检查页面版本、必需附件并填写意见后批准待审批报销；不能自审，此时尚不登记支付或返还差价。
    // Let the direct manager verify the displayed version and required evidence and approve a pending claim with a comment; forbid self-review and leave payment and difference refunds for payment registration.
    CourseFeeClaim approveClaim(Long claimId, String comment, Integer expectedVersion);
    // 直属经理校验页面版本并填写原因拒绝待审批报销；这不会取消已完成的培训，也不会返还其资金或天数。
    // Let the direct manager reject a pending claim with a reason after checking the displayed version; completed training remains recorded and neither its money nor days are restored.
    CourseFeeClaim rejectClaim(Long claimId, String reason, Integer expectedVersion);
    // 管理员为已批准报销登记合法的支付时间，并返还原课程费用与实际报销金额的差价；不返还天数，也不允许重复登记。
    // Let an admin register a valid payment time for an approved claim and restore the difference between the original fee and actual claim; do not restore days or allow repeated registration.
    CourseFeeClaim markReimbursed(Long claimId, LocalDateTime paymentTime);
}
