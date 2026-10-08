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


    // 每个批次的最大人数，必须为正整数。
    // Maximum participants for this batch; must be a positive integer.
    @Column(name = "batch_size", nullable = false)
    private Integer batchSize;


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

    public CourseBatch(Course course, CourseBatchStatus batchStatus, LocalDate startDate, LocalTime startTime, Integer batchSize)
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
        this.course = course;
        this.batchStatus = batchStatus;
        this.startDate = startDate;
        this.startTime = startTime;
        setBatchSize(batchSize);
    }
    // 返回批次人数上限。
    // Return the maximum participant count.
    public Integer getBatchSize() {
        return batchSize;
    }

    // 实体校验正整数；已占用人数由 Service 在批次锁内检查。
    // Validate positivity here; the service checks occupied seats while holding the batch lock.
    public void setBatchSize(Integer batchSize) {
        if (batchSize == null || batchSize <= 0) {
            throw new IllegalArgumentException("Batch size must be a positive integer");
        }
        this.batchSize = batchSize;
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
    // 批次只读取课程统一时长，不保存或单独修改时长。
    // Read the parent course duration without storing or independently editing it on the batch.
    @jakarta.persistence.Transient
    public BigDecimal getDuration() { return course.getDuration(); }

    // 兼容批次详情的只读费用展示；数据库中批次不再保存价格。
    // Expose the parent price for batch detail responses; batches no longer persist a fee.
    @jakarta.persistence.Transient
    public BigDecimal getCourseFee() { return course.getCourseFee(); }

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
