package sg.edu.nus.iss.cats.service.impl;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;
import sg.edu.nus.iss.cats.entity.*;
import sg.edu.nus.iss.cats.enums.*;
import sg.edu.nus.iss.cats.repository.*;
import sg.edu.nus.iss.cats.service.CourseFeeClaimService;
import sg.edu.nus.iss.cats.service.model.AttachmentUpload;
import sg.edu.nus.iss.cats.service.storage.AttachmentStorage;
import sg.edu.nus.iss.cats.service.support.*;
import sg.edu.nus.iss.cats.service.validation.CourseFeeClaimValidator;

@Service
@Transactional(readOnly = true)
public class CourseFeeClaimServiceImpl implements CourseFeeClaimService {
    private final CourseFeeClaimRepository claims;
    private final CourseApplicationRepository applications;
    private final ClaimAttachmentRepository attachments;
    private final AttachmentStorage storage;
    private final ServiceAccess access;
    private final CourseFeeClaimValidator validator;
    private final TrainingReservations reservations;
    private final TrainingTime time;

    // 通过构造器接收并保存所需的 Repository 或辅助组件，供报销提交、审批及支付登记使用；依赖由 Spring 注入。
    // Receive and retain the repositories or helpers needed for claim submission, review and payment registration; Spring supplies these dependencies.
    public CourseFeeClaimServiceImpl(CourseFeeClaimRepository claims, CourseApplicationRepository applications,
            ClaimAttachmentRepository attachments, AttachmentStorage storage, ServiceAccess access,
            CourseFeeClaimValidator validator, TrainingReservations reservations, TrainingTime time) {
        this.claims = claims;
        this.applications = applications;
        this.attachments = attachments;
        this.storage = storage;
        this.access = access;
        this.validator = validator;
        this.reservations = reservations;
        this.time = time;
    }

    // 查询当前员工或经理自己的报销记录，按提交时间倒序返回。
    // Return the current staff member's or manager's reimbursement claims, newest first.
    @Override
    public List<CourseFeeClaim> getMyClaims() {
        return claims.findForEmployee(access.staff().getEmployeeId());
    }

    // 查询一条报销记录；只有申请人本人、直属经理或管理员可以查看。
    // Return one claim after checking that the caller is its owner, their direct manager or an admin.
    @Override
    public CourseFeeClaim getClaimById(Long claimId) {
        ServiceChecks.id(claimId, "Claim ID");
        CourseFeeClaim claim = ServiceChecks.found(claims.findById(claimId), "Course fee claim");
        access.view(claim.getCourseApplication().getTrainingBalance().getEmployee());
        return claim;
    }

    // 经理查询直属员工的报销记录；status 为 null 时返回所有报销状态的记录。
    // Let a manager list direct reports' claims; a null status includes every claim status.
    @Override
    public List<CourseFeeClaim> getTeamClaims(ClaimStatus status) {
        Employee manager = access.manager();
        if (status != null) return claims.findForManager(manager.getEmployeeId(), status);
        List<CourseFeeClaim> result = new ArrayList<>();
        for (ClaimStatus item : ClaimStatus.values()) result.addAll(claims.findForManager(manager.getEmployeeId(), item));
        return result;
    }

    // 仅管理员可查询系统中的全部报销记录，用于支付登记和管理。
    // Let only an admin list all claims for payment registration and administration.
    @Override
    public List<CourseFeeClaim> getAllClaims() {
        access.admin(); return claims.findAll();
    }

    // 申请人为已完成且由本人支付的收费课程提交一次报销；校验金额及收据、结业证明，并在同一事务中保存记录和附件元数据。
    // Let the owner submit one claim for completed, personally paid training; validate the amount, receipt and certificate and save the claim and attachment metadata in one transaction.
    @Override
    // 等待父申请写锁后读取最新已提交记录，避免旧事务快照漏掉并发创建的报销。
    // Read the latest committed claims after acquiring the parent lock, avoiding stale snapshots during concurrent creation.
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public CourseFeeClaim submitClaim(Long applicationId, BigDecimal amount, boolean personallyPaid, List<AttachmentUpload> uploads) {
        Employee employee = access.staff();
        ServiceChecks.id(applicationId, "Application ID");
        CourseApplication application = ServiceChecks.found(applications.findForUpdate(applicationId), "Course application");
        access.owner(employee, application.getTrainingBalance().getEmployee());
        if (claims.existsByCourseApplication_ApplicationIdAndStatusNot(applicationId, ClaimStatus.WITHDRAWN))
            throw new IllegalStateException("This application already has a claim");
        validator.validateSubmission(application, amount, personallyPaid, uploads);
        CourseFeeClaim claim = claims.save(new CourseFeeClaim(amount, application));
        // 报销记录及两类必需附件一起提交；事务回滚时由存储组件清理新文件。
        // The claim and both required evidence types commit together. Storage removes files on rollback.
        for (AttachmentUpload upload : uploads) {
            String key = storage.store(upload);
            attachments.save(new ClaimAttachment(upload.type(), upload.fileName(), key, upload.mimeType(), claim));
        }
        return claims.saveAndFlush(claim);
    }

    // 在写锁和版本检查下更新金额及可选附件；失败时全部回滚。
    // Update the amount and optional evidence under a write lock and version check; roll back all changes on failure.
    @Override
    @Transactional(isolation = Isolation.SERIALIZABLE)
    public CourseFeeClaim updateClaim(Long claimId, BigDecimal amount, Integer expectedVersion, List<AttachmentUpload> replacements) {
        CourseFeeClaim claim = lockOwnedPending(claimId, expectedVersion);
        claim.updateAmount(amount);
        if (replacements != null) {
            for (AttachmentUpload upload : replacements) {
                String key = storage.store(upload);
                for (ClaimAttachment old : attachments.findByCourseFeeClaim_ClaimIdOrderByUploadedAtAsc(claimId)) {
                    if (old.getAttachmentType() == upload.type()) {
                        attachments.delete(old);
                        storage.deleteAfterCommit(old.getStorageKey());
                    }
                }
                attachments.save(new ClaimAttachment(upload.type(), upload.fileName(), key, upload.mimeType(), claim));
            }
        }
        requireEvidence(claimId);
        return claims.saveAndFlush(claim);
    }

    // 撤回不会返还预算或天数；课程已经完成，只有实际支付时才结算差价。
    // Withdrawal does not refund budget or days; training is complete and only payment settles the fee difference.
    @Override
    @Transactional(isolation = Isolation.SERIALIZABLE)
    public CourseFeeClaim withdrawClaim(Long claimId, Integer expectedVersion) {
        CourseFeeClaim claim = lockOwnedPending(claimId, expectedVersion);
        claim.withdraw();
        return claims.saveAndFlush(claim);
    }

    // 先验证本人归属，再检查显示版本和待审批状态，防止越权或覆盖新记录。
    // Check ownership before the displayed version and pending state to prevent unauthorized or stale changes.
    private CourseFeeClaim lockOwnedPending(Long claimId, Integer expectedVersion) {
        Employee employee = access.staff();
        CourseFeeClaim claim = lock(claimId);
        access.owner(employee, claim.getCourseApplication().getTrainingBalance().getEmployee());
        if (expectedVersion == null || expectedVersion < 0) throw new IllegalArgumentException("The displayed claim version is required");
        if (!expectedVersion.equals(claim.getVersion())) throw new jakarta.persistence.OptimisticLockException("The claim changed. Reload it before retrying.");
        if (!claim.isPending()) throw new IllegalStateException("Only pending claims can be edited or withdrawn");
        return claim;
    }

    // 直属经理检查页面版本、必需附件并填写意见后批准待审批报销；不能自审，此时尚不登记支付或返还差价。
    // Let the direct manager verify the displayed version and required evidence and approve a pending claim with a comment; forbid self-review and leave payment and difference refunds for payment registration.
    @Override
    @Transactional(isolation = Isolation.SERIALIZABLE)
    public CourseFeeClaim approveClaim(Long claimId, String comment, Integer expectedVersion) {
        Employee manager = access.manager(); CourseFeeClaim claim = lock(claimId);
        access.review(manager, claim.getCourseApplication().getTrainingBalance().getEmployee());
        requireVersion(claim, expectedVersion);
        requireEvidence(claimId);
        claim.approve(manager, ServiceChecks.text(comment, "Review comment", 255));
        return claims.saveAndFlush(claim);
    }

    // 直属经理校验页面版本并填写原因拒绝待审批报销；这不会取消已完成的培训，也不会返还其资金或天数。
    // Let the direct manager reject a pending claim with a reason after checking the displayed version; completed training remains recorded and neither its money nor days are restored.
    @Override
    @Transactional(isolation = Isolation.SERIALIZABLE)
    public CourseFeeClaim rejectClaim(Long claimId, String reason, Integer expectedVersion) {
        Employee manager = access.manager(); CourseFeeClaim claim = lock(claimId);
        access.review(manager, claim.getCourseApplication().getTrainingBalance().getEmployee());
        requireVersion(claim, expectedVersion);
        claim.reject(manager, ServiceChecks.text(reason, "Rejection reason", 255));
        // 拒绝报销凭证不会取消已完成的培训，因此不会返还培训天数。
        // Rejecting evidence is not cancellation of training already completed; no days are restored.
        return claims.saveAndFlush(claim);
    }

    // 管理员为已批准报销登记合法的支付时间，并返还原课程费用与实际报销金额的差价；不返还天数，也不允许重复登记。
    // Let an admin register a valid payment time for an approved claim and restore the difference between the original fee and actual claim; do not restore days or allow repeated registration.
    @Override
    @Transactional(isolation = Isolation.SERIALIZABLE)
    public CourseFeeClaim markReimbursed(Long claimId, LocalDateTime paymentTime) {
        access.admin(); CourseFeeClaim claim = lock(claimId);
        if (paymentTime == null || paymentTime.isAfter(time.now()))
            throw new IllegalArgumentException("A payment time that is not in the future is required");
        if (claim.getReviewedAt() != null && paymentTime.isBefore(claim.getReviewedAt()))
            throw new IllegalArgumentException("Payment cannot precede claim approval");
        // 先进行状态转换检查，拒绝重复登记支付，再执行差价返还。
        // This transition rejects repeated payment registration before any money is restored.
        claim.markReimbursed(paymentTime);
        BigDecimal difference = claim.getCourseApplication().getCourseBatch().getCourseFee().subtract(claim.getClaimAmount());
        if (difference.signum() < 0) throw new IllegalStateException("Claim amount exceeds the reserved course fee");
        EmployeeTrainingBalance balance = reservations.lockBalance(claim.getCourseApplication().getTrainingBalance().getEmployeeId());
        balance.restoreBudget(difference);
        // 资金已在课程申请提交时扣减；培训天数保持已使用状态。
        // Budget was deducted at application submission. Training days remain consumed.
        return claims.saveAndFlush(claim);
    }

    // 在持有报销写锁并确认审批权限后检查页面版本，拒绝旧金额或旧附件的审批请求。
    // Check the displayed version after locking and authorizing review, rejecting decisions based on stale amounts or evidence.
    private void requireVersion(CourseFeeClaim claim, Integer expectedVersion) {
        if (expectedVersion == null || expectedVersion < 0)
            throw new IllegalArgumentException("The displayed claim version is required");
        if (!expectedVersion.equals(claim.getVersion()))
            throw new jakarta.persistence.OptimisticLockException("The claim changed. Reload it and review the latest evidence before retrying.");
    }

    // 检查报销 ID 后以写锁读取记录，避免并发审批或支付登记同时修改同一笔报销。
    // Validate the claim ID and acquire its write lock to protect the same claim against concurrent reviews or payment registration.
    private CourseFeeClaim lock(Long id) {
        ServiceChecks.id(id, "Claim ID");
        return ServiceChecks.found(claims.findForUpdate(id), "Course fee claim");
    }

    // 查询报销附件类型，确认收据和结业证明同时存在；缺少任何一种就拒绝批准。
    // Check attachment types and require both a receipt and a completion certificate before approval.
    private void requireEvidence(Long claimId) {
        boolean receipt = false; boolean certificate = false;
        for (ClaimAttachment item : attachments.findByCourseFeeClaim_ClaimIdOrderByUploadedAtAsc(claimId)) {
            if (item.getAttachmentType() == AttachmentType.RECEIPT) receipt = true;
            if (item.getAttachmentType() == AttachmentType.COMPLETION_CERTIFICATE) certificate = true;
        }
        if (!receipt || !certificate) throw new IllegalStateException("A receipt and completion certificate are required");
    }
}
