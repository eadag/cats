package sg.edu.nus.iss.cats.entity;

import java.time.LocalDateTime;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.Id;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.PrePersist;
import jakarta.persistence.PreUpdate;
import jakarta.persistence.Table;
import jakarta.persistence.Version;
import sg.edu.nus.iss.cats.enums.ApplicationStatus;
@Entity 
@Table (name = "course_application")
public class CourseApplication {
    @Id 
    @GeneratedValue (strategy = jakarta.persistence.GenerationType.IDENTITY)
    @Column (name = "application_id", nullable = false, unique = true)
    private Long applicationId;

    @Column (name = "justification", nullable = false, length = 255)
    private String justification;

    // 培训期间的工作交接安排为选填，留空时保存为 NULL。
    // Work coverage during training is optional; blank input is stored as NULL.
    @Column(name = "dissemination", nullable = true, length = 1000)
    private String dissemination;

    @Enumerated (jakarta.persistence.EnumType.STRING)
    @Column (name = "application_status", nullable = false, length = 50)
    private ApplicationStatus applicationStatus;

    @Column (name = "review_comment", nullable = true, length = 255)
    private String reviewComment;

    @Column (name = "reviewed_at", nullable = true)
    private LocalDateTime reviewAt;
    
    @Column (name = "experience_comments", nullable = true, length = 255)
    private String experienceComment;

    // 满意度由员工完成课程时填写；旧记录在尚未评价时保持为空。
    // Staff provide satisfaction on completion; unrated historical records remain null.
    @Column(name = "satisfaction_rating")
    private Integer satisfactionRating;

    // 返回该次培训的个人评分，不是课程平均分。
    // Return this attendance's individual score, not the course average.
    public Integer getSatisfactionRating() { return satisfactionRating; }

    // 保存完成时的奖励快照；未完成或未评级课程为零，不随课程等级变化。
    // Snapshot the reward on completion; incomplete or unrated courses earn zero, unaffected by later level changes.
    @Column(name = "earned_lightning", nullable = false)
    private int earnedLightning = 0;

    // 返回本次申请实际获得的奖励，不重新计算当前课程等级。
    // Return the reward earned by this application without recalculating the current course level.
    public int getEarnedLightning() { return earnedLightning; }

    @Column (name = "complete_at", nullable = true)
    private LocalDateTime completedAt;

    @Column (name = "submitted_at", nullable = false)
    private LocalDateTime submittedAt;

    @Column (name = "updated_at", nullable = false)
    private LocalDateTime updatedAt;

    @Version 
    @Column (name = "version", nullable = false)
    private Integer version;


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

    @ManyToOne (fetch = jakarta.persistence.FetchType.LAZY, optional = false) // many course applications can belong to one employee, and employee is mandatory for each course application
    @jakarta.persistence.JoinColumn (name = "employee_id", nullable = false)
    private EmployeeTrainingBalance trainingBalance;

    @ManyToOne (fetch = jakarta.persistence.FetchType.LAZY, optional = false) // many course applications can belong to one course batch, and course batch is mandatory for each course application
    @jakarta.persistence.JoinColumn (name = "batch_id", nullable = false)
    private CourseBatch courseBatch;

    @ManyToOne (fetch = jakarta.persistence.FetchType.LAZY, optional = true) // many course applications can be reviewed by one employee, and employee is mandatory for each course application
    @jakarta.persistence.JoinColumn (name = "reviewed_by", nullable = true)
    private Employee reviewedBy;

    protected CourseApplication() {
        // Default constructor for JPA
    }
    public CourseApplication(String justification, String dissemination, EmployeeTrainingBalance trainingBalance, CourseBatch courseBatch) {
        if(justification == null || justification.isBlank()){
            throw new IllegalArgumentException("Justification cannot be blank");
        }
        if(justification.length() > 255){
            throw new IllegalArgumentException("Justification cannot exceed 255 characters");
        }
        if(trainingBalance == null){
            throw new IllegalArgumentException("Training balance cannot be null");
        }
        if(courseBatch == null){
            throw new IllegalArgumentException("Course batch cannot be null");
        }
        this.dissemination = validateDissemination(dissemination);
        this.justification = justification;
        this.trainingBalance = trainingBalance;
        this.courseBatch = courseBatch;
        this.applicationStatus = ApplicationStatus.APPLIED;
    }
    public Long getApplicationId() {
        return applicationId;
    }
    public ApplicationStatus getApplicationStatus() {
        return applicationStatus;
    }
    public String getReviewComment() {
        return reviewComment;  
    }
    public String getExperienceComment() {
        return experienceComment;
    }
    public LocalDateTime getReviewAt() {
        return reviewAt;
    }
    public LocalDateTime getCompletedAt() {
        return completedAt;
    }
    public LocalDateTime getSubmittedAt() {
        return submittedAt;
    }
    public LocalDateTime getUpdatedAt() {
        return updatedAt;
    }
    public Integer getVersion() {
        return version;
    }
    public EmployeeTrainingBalance getTrainingBalance() {
        return trainingBalance;
    }
    public CourseBatch getCourseBatch() {
        return courseBatch; 
    }
    public Employee getReviewedBy() {
        return reviewedBy;
    }
    public String getJustification() {
        return justification;
    }
    // 返回选填的工作交接内容；未填写时返回 null。
    // Return optional work coverage details, or null when not supplied.
    public String getDissemination() {
        return dissemination;
    }

    // 校验长度并统一空白输入，供创建和修改申请复用。
    // Check length and normalize blank input for both creation and updates.
    private static String validateDissemination(String dissemination) {
        if (dissemination == null) {
            return null;
        }
        if (dissemination.length() > 1000) {
            throw new IllegalArgumentException("Dissemination cannot exceed 1000 characters");
        }
        if (dissemination.isBlank()) {
            return null;
        }
        return dissemination.strip();
    }

    public boolean isPendingReview() {// Check if the application status is either APPLIED or UPDATED
        return applicationStatus == ApplicationStatus.APPLIED || applicationStatus == ApplicationStatus.UPDATED;
    }
    // 同时更新待审批申请的理由和交接安排；空白或 null 会清除原交接内容。
    // Update pending application details; blank or null clears existing work coverage.
    public void updateDetails(String justification, String dissemination){
        if(!isPendingReview()){
            throw new IllegalStateException("Only pending application can be updated");

        }

        if(justification == null || justification.isBlank()){
            throw new IllegalArgumentException("Justification cannot be blank");
        }

        if(justification.length() > 255){
            throw new IllegalArgumentException("Justification cannot exceed 255 characters");
        }
        // 所有校验通过后才修改对象，避免只更新部分字段。
        // Mutate the object only after all checks pass to avoid partial updates.
        String checkedDissemination = validateDissemination(dissemination);
        this.justification = justification;
        this.dissemination = checkedDissemination;
        this.applicationStatus = ApplicationStatus.UPDATED;
    }

    public void approve(Employee reviewer, String comment){// Approve the application, set the reviewer, comment, and review timestamp
        if(!isPendingReview()){
            throw new IllegalStateException("Only pending application can be approved");
        }

        if(reviewer == null){
            throw new IllegalArgumentException("Reviewer cannot be null");
        }

        if(comment != null && comment.length() > 255){
            throw new IllegalArgumentException("Comment cannot exceed 255 characters");
        }
        this.applicationStatus = ApplicationStatus.APPROVED;
        this.reviewedBy = reviewer;
        this.reviewComment = comment;
        this.reviewAt = LocalDateTime.now();
    }

    public void reject(Employee reviewer, String comment){// Reject the application, set the reviewer, comment, and review timestamp
        if(!isPendingReview()){
            throw new IllegalStateException("Only pending application can be rejected");
        }
        if(comment == null || comment.isBlank()){
            throw new IllegalArgumentException("A rejection reason must be provided");
        }

        if(reviewer == null){
            throw new IllegalArgumentException("Reviewer cannot be null");
        }

        if(comment != null && comment.length() > 255){
            throw new IllegalArgumentException("Comment cannot exceed 255 characters");
        }
        this.applicationStatus = ApplicationStatus.REJECTED;
        this.reviewedBy = reviewer;
        this.reviewComment = comment;
        this.reviewAt = LocalDateTime.now();
    }

    // Withdrawal is a logical deletion of a pending application; the service releases its reservation.
    public void withdraw() {
        if (!isPendingReview()) throw new IllegalStateException("Only pending applications can be withdrawn");
        this.applicationStatus = ApplicationStatus.DELETED;
    }

    public void cancel(){// Cancel pending or approved training; the service releases its reservation.
        boolean canCancel = isPendingReview() || applicationStatus == ApplicationStatus.APPROVED;
        if(!canCancel){
            throw new IllegalStateException("Only pending or approved application can be cancelled");
        }
        
        this.applicationStatus = ApplicationStatus.CANCELLED;
    }

    // 必填培训反馈通过校验后才标记完成，同时保留原审批记录。
    // Mark completion only after validating required training feedback, retaining the original review record.
    public void complete(String comment, Integer rating){
        if(applicationStatus != ApplicationStatus.APPROVED){
            throw new IllegalStateException("Only approved application can be completed");
        }

        String feedback = DomainChecks.requiredText(comment, "Training feedback", 255);
        if (rating == null || rating < 1 || rating > 5) {
            throw new IllegalArgumentException("Select a satisfaction rating from 1 to 5");
        }
        // 状态检查阻止重复完成，奖励与反馈在同一次事务中保存。
        // The status guard prevents repeat completion; save the reward and feedback in the same transaction.
        Integer level = courseBatch.getCourse().getGemCount();
        this.earnedLightning = level == null ? 0 : level;
        this.satisfactionRating = rating;
        this.applicationStatus = ApplicationStatus.COMPLETED;
        this.experienceComment = feedback;
        this.completedAt = LocalDateTime.now();
    }




    
}
