package sg.edu.nus.iss.cats.service.validation;

import java.math.BigDecimal;
import java.util.List;
import org.springframework.stereotype.Component;
import sg.edu.nus.iss.cats.entity.CourseApplication;
import sg.edu.nus.iss.cats.enums.*;
import sg.edu.nus.iss.cats.service.model.AttachmentUpload;
import sg.edu.nus.iss.cats.service.support.ServiceChecks;

@Component
public class CourseFeeClaimValidator {

    // 检查申请已完成、不是免费内部培训、由本人付款、金额大于零且不超过课程费，并同时提供收据和结业证明。
    // Require completed non-internal training, personal payment, a positive amount within the course fee, and both a receipt and completion certificate.
    public void validateSubmission(CourseApplication application, BigDecimal amount,
            boolean personallyPaid, List<AttachmentUpload> uploads) {
        if (application.getApplicationStatus() != ApplicationStatus.COMPLETED)
            throw new IllegalStateException("Only completed training can be claimed");
        if (application.getCourseBatch().getCourse().getCourseCategory().getCategoryName() == CourseCategoryName.INTERNAL)
            throw new IllegalStateException("Internal training has no reimbursable course fee");
        if (!personallyPaid) throw new IllegalArgumentException("Only personally paid course fees can be claimed");
        ServiceChecks.nonNegative(amount, "Claim amount");
        if (amount.signum() <= 0 || amount.compareTo(application.getCourseBatch().getCourseFee()) > 0)
            throw new IllegalArgumentException("Claim amount must be positive and cannot exceed the course fee");
        boolean receipt = false;
        boolean certificate = false;
        if (uploads == null || uploads.isEmpty()) throw new IllegalArgumentException("Supporting attachments are required");
        for (AttachmentUpload upload : uploads) {
            if (upload == null || upload.type() == null) throw new IllegalArgumentException("Attachment type is required");
            if (upload.type() == AttachmentType.RECEIPT) receipt = true;
            if (upload.type() == AttachmentType.COMPLETION_CERTIFICATE) certificate = true;
        }
        if (!receipt || !certificate)
            throw new IllegalArgumentException("A receipt and a completion certificate are required");
    }
}
