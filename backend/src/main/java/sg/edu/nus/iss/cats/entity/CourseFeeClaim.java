package sg.edu.nus.iss.cats.entity;

import java.math.BigDecimal;
import java.time.LocalDateTime;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Version;
import jakarta.persistence.PrePersist;
import jakarta.persistence.PreUpdate;
import jakarta.persistence.Table;
import sg.edu.nus.iss.cats.enums.ClaimStatus;
@Entity 
@Table (name = "course_fee_claim")
public class CourseFeeClaim {
    @Id 
    @GeneratedValue (strategy = jakarta.persistence.GenerationType.IDENTITY)
    @Column (name = "claim_id", nullable = false, unique = true)
    private Long claimId;

    @Column (name = "claim_amount", nullable = false, precision = 10, scale = 2)
    private BigDecimal claimAmount;

    @Column (name = "status", nullable = false)
    @Enumerated (EnumType.STRING)
    private ClaimStatus status;

    @Column (name = "submitted_at", nullable = false)
    private LocalDateTime submittedAt;

    @Column (name = "review_comment", nullable = true)
    private String reviewComment;

    @Column (name = "reviewed_at", nullable = true)
    private LocalDateTime reviewedAt;

    @Column (name = "reimbursed_at", nullable = true)
    private LocalDateTime reimbursedAt;

    @Column (name = "update_at", nullable = false)
    private LocalDateTime updatedAt;

    // 记录版本防止旧页面覆盖较新的报销修改。
    // Track the version so stale pages cannot overwrite newer claim changes.
    @Version
    @Column(name = "version", nullable = false)
    private Integer version = 0;

    // 返回页面进行并发检查所需的版本号。
    // Return the version required for concurrent-edit checks.
    public Integer getVersion() { return version; }

    // 只允许修改待审批报销的金额，并保留原课程申请。
    // Allow amount changes only while pending, retaining the original course application.
    public void updateAmount(BigDecimal amount) {
        if (!isPending()) throw new IllegalStateException("Only pending claims can be edited");
        BigDecimal checked = DomainChecks.positiveDecimal(amount, "Claim amount");
        if (checked.compareTo(courseApplication.getCourseBatch().getCourseFee()) > 0)
            throw new IllegalArgumentException("Claim amount cannot exceed the course fee");
        this.claimAmount = checked;
        this.updatedAt = LocalDateTime.now();
    }

    // 撤回待审批报销，保留记录和附件，不改变已完成的课程或培训额度。
    // Withdraw a pending claim while retaining its record and evidence, without changing completed training or allowance.
    public void withdraw() {
        if (!isPending()) throw new IllegalStateException("Only pending claims can be withdrawn");
        this.status = ClaimStatus.WITHDRAWN;
    }

    @PrePersist 
    private void prePersist() {
        LocalDateTime now = LocalDateTime.now();
        this.submittedAt = now;
        this.updatedAt = now;   
    }
    @PreUpdate 
    private void preUpdate() {
        this.updatedAt = LocalDateTime.now();
    }

    @ManyToOne (fetch = jakarta.persistence.FetchType.LAZY, optional = false)
    @JoinColumn (name = "application_id", nullable = false)
    private CourseApplication courseApplication;

    @ManyToOne (fetch = jakarta.persistence.FetchType.LAZY, optional = true)
    @JoinColumn (name = "reviewed_by", nullable = true)
    private Employee reviewedBy;
    
    protected CourseFeeClaim() {
        // Default constructor for JPA
    }
    public CourseFeeClaim(BigDecimal claimAmount, CourseApplication courseApplication) {
        BigDecimal checkedAmount = DomainChecks.positiveDecimal(claimAmount, "Claim amount");
        if(courseApplication == null) {
            throw new IllegalArgumentException("Course application cannot be null");
        }
        // 保留现有费用上限校验；以后迁入业务校验器时，应先保证替代校验已经生效。
        if(checkedAmount.compareTo(courseApplication.getCourseBatch().getCourseFee()) > 0) {
            throw new IllegalArgumentException("Claim amount cannot exceed the course fee");
        }
       
        this.claimAmount = checkedAmount;
        this.courseApplication = courseApplication;
        this.status = ClaimStatus.SUBMITTED;
    }
    public Long getClaimId() {
        return claimId;
    }
    public BigDecimal getClaimAmount() {
        return claimAmount;
    }
    public ClaimStatus getStatus() {
        return status;
    }
    public LocalDateTime getSubmittedAt() {
        return submittedAt;
    }
    public String getReviewComment() {
        return reviewComment;
    }
    public LocalDateTime getReviewedAt() {
        return reviewedAt;
    }
    public LocalDateTime getReimbursedAt() {
        return reimbursedAt;
    }
    public LocalDateTime getUpdatedAt() {
        return updatedAt;
    }
    public CourseApplication getCourseApplication() {
        return courseApplication;
    }

    public Employee getReviewedBy() {
        return reviewedBy;
    }
    public boolean isPending() {
        return this.status == ClaimStatus.SUBMITTED;
    }
    public void approve(Employee reviewer, String comment) {
        if(!isPending()) {
            throw new IllegalStateException("Only pending claims can be approved");
        }
        if(reviewer == null) {
            throw new IllegalArgumentException("Reviewer cannot be null");
        }
        if(comment != null && comment.length() > 255) {
            throw new IllegalArgumentException("Comment cannot exceed 255 characters");
        }
        this.status = ClaimStatus.APPROVED;
        this.reviewedBy = reviewer;
        this.reviewComment = comment;
        this.reviewedAt = LocalDateTime.now();
    }
    public void reject(Employee reviewer, String reason){
        if(!isPending()){
            throw new IllegalStateException("Only pending claims can be rejected");
        }
        if(reviewer == null){
            throw new IllegalArgumentException("Reviewer cannot be null");
        }
        if(reason == null || reason.isBlank()){
            throw new IllegalArgumentException("A rejection reason must be provided");
        }
        if(reason.length()>255){
            throw new IllegalArgumentException("Rejection reason cannot exceed 255 characters");
        }
        this.status = ClaimStatus.REJECTED;
        this.reviewedBy = reviewer;
        this.reviewComment = reason;
        this.reviewedAt = LocalDateTime.now();

    }

    
    public void markReimbursed(LocalDateTime paymentTime)
    {
        if(this.status != ClaimStatus.APPROVED)
        {
            throw new IllegalStateException("Only approved claims can be marked as reimbursed");
        }
        if(paymentTime == null)
        {
            throw new IllegalArgumentException("Payment time cannot be null");

        }
        this.status = ClaimStatus.REIMBURSED;
        this.reimbursedAt = paymentTime;
    }

}
