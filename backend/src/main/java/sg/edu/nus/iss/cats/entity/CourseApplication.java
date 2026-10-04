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

    @Enumerated (jakarta.persistence.EnumType.STRING)
    @Column (name = "application_status", nullable = false, length = 50)
    private ApplicationStatus applicationStatus;

    @Column (name = "review_comment", nullable = true, length = 255)
    private String reviewComment;

    @Column (name = "reviewed_at", nullable = true)
    private LocalDateTime reviewAt;
    
    @Column (name = "experience_comments", nullable = true, length = 255)
    private String experienceComment;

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
    public CourseApplication(String justification, EmployeeTrainingBalance trainingBalance, CourseBatch courseBatch) {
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
    public boolean isPendingReview() {// Check if the application status is either APPLIED or UPDATED
        return applicationStatus == ApplicationStatus.APPLIED || applicationStatus == ApplicationStatus.UPDATED;
    }
    public void updateDetails(String justification){// Update the justification and set the application status to UPDATED
        if(!isPendingReview()){
            throw new IllegalStateException("Only pending application can be updated");

        }

        if(justification == null || justification.isBlank()){
            throw new IllegalArgumentException("Justification cannot be blank");
        }

        if(justification.length() > 255){
            throw new IllegalArgumentException("Justification cannot exceed 255 characters");
        }
        this.justification = justification;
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

    public void complete(String comment){// Record completion without overwriting the approval record.
        if(applicationStatus != ApplicationStatus.APPROVED){
            throw new IllegalStateException("Only approved application can be completed");
        }

        if(comment != null && comment.length() > 255){
            throw new IllegalArgumentException("Comment cannot exceed 255 characters");
        }
        this.applicationStatus = ApplicationStatus.COMPLETED;
        this.experienceComment = comment;
        this.completedAt = LocalDateTime.now();
    }




    
}
