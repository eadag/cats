package sg.edu.nus.iss.cats.entity;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.Id;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.PrePersist;
import jakarta.persistence.PreUpdate;
import jakarta.persistence.Table;
import sg.edu.nus.iss.cats.enums.CourseBatchStatus;


@Entity 
@Table (name = "course_batch")
public class CourseBatch {
    @Id 
    @GeneratedValue (strategy = jakarta.persistence.GenerationType.IDENTITY)
    @Column (name = "batch_id", nullable = false, unique = true)
    private Long batchId;

    @ManyToOne (fetch = jakarta.persistence.FetchType.LAZY, optional = false) // many course batches can belong to one course, and course is mandatory for each course batch
    @jakarta.persistence.JoinColumn (name = "course_id", nullable = false)
    private Course course;

    @Enumerated (EnumType.STRING)
    @Column (name = "batch_status", nullable = false)
    private CourseBatchStatus batchStatus;

    @Column  (name = "start_date", nullable = false)
    private LocalDate startDate;

    @Column (name = "duration", nullable = false, precision = 10, scale = 2)
    private BigDecimal duration;

    @Column (name = "course_fee", nullable = false, precision = 10, scale = 2)
    private BigDecimal courseFee;

    @Column (name = "create_time", nullable = false, updatable = false)
    private LocalDateTime createAt;

    @Column (name = "update_time", nullable = false)
    private LocalDateTime updateAt;

    @Column (name = "start_time", nullable = false)
    private LocalTime startTime;

    @PrePersist 
    private void prePersist() {
        LocalDateTime now = LocalDateTime.now();
        this.createAt = now;
        this.updateAt = now;
    }
    @PreUpdate 
    private void preUpdate() {
        this.updateAt = LocalDateTime.now();

    }

    protected CourseBatch() {
        // Default constructor for JPA
    }

    public CourseBatch(Course course, CourseBatchStatus batchStatus, LocalDate startDate, BigDecimal duration, BigDecimal courseFee, LocalTime startTime) 
    {
        if(course == null )
        {
            throw new IllegalArgumentException("Course cannot be null");
        }
        if(batchStatus == null)
        {
            throw new IllegalArgumentException("Batch status cannot be null");
        }
        if(startDate == null)
        {
            throw new IllegalArgumentException("Start date cannot be null");
        }
        if(startTime == null)
        {
            throw new IllegalArgumentException("Start time cannot be null");

        }
        BigDecimal checkedDuration = DomainChecks.positiveDecimal(duration, "Duration");
        BigDecimal checkedFee = DomainChecks.nonNegativeDecimal(courseFee, "Course fee");
        this.course = course;
        this.batchStatus = batchStatus;
        this.startDate = startDate;
        this.duration = checkedDuration;
        this.courseFee = checkedFee;
        this.startTime = startTime;
    }
    public Long getBatchId() {
        return batchId;
    }
    public Course getCourse() {
        return course;
    }
    public void setCourse(Course course) {
        if(course == null)
        {
            throw new IllegalArgumentException("Course cannot be null");
        }
        this.course = course;
    }
    public CourseBatchStatus getBatchStatus() {
        return batchStatus;
    }
    public LocalDate getStartDate() {
        return startDate;
    }
    public void setStartDate(LocalDate startDate) {
        if(startDate == null )
        {
            throw new IllegalArgumentException("Course start date cannot be null");
        }
        this.startDate = startDate;
    }
    public BigDecimal getDuration() {
        return duration;
    }
    public void setDuration(BigDecimal duration) {
        this.duration = DomainChecks.positiveDecimal(duration, "Duration");
    }
    public BigDecimal getCourseFee() {
        return courseFee;
    }
    public void setCourseFee(BigDecimal courseFee) {
        this.courseFee = DomainChecks.nonNegativeDecimal(courseFee, "Course fee");
    }
    public LocalDateTime getCreateAt() {
        return createAt;
    }
    public LocalDateTime getUpdateAt() {
        return updateAt;
    }
    public LocalTime getStartTime() {
        return startTime;
    }
    public void setStartTime(LocalTime startTime) {
        if(startTime == null)
        {
            throw new IllegalArgumentException("Course start time cannot be null");
        }
        this.startTime = startTime;
    }
    public boolean isOpen()
    {
        return this.batchStatus == CourseBatchStatus.OPEN;
    }

    
    public void closeRegistration()
    {
        if(!isOpen()){
            throw new IllegalStateException("Only open batches can be closed");

        }
        this.batchStatus = CourseBatchStatus.CLOSED;
    }

    
    public void openRegistration()
    {
        if(this.batchStatus != CourseBatchStatus.CLOSED)
        {
            throw new IllegalStateException("Only closed batches can be opened");
        }
        this.batchStatus = CourseBatchStatus.OPEN;

    }

    
    public void cancel()
    {
        if(this.batchStatus != CourseBatchStatus.OPEN && this.batchStatus != CourseBatchStatus.CLOSED)
        {
            throw new IllegalStateException("Only open or closed batches can be cancelled");
        }
        this.batchStatus = CourseBatchStatus.CANCELLED;
    }


}
