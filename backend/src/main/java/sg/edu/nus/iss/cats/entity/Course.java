package sg.edu.nus.iss.cats.entity;

import java.time.LocalDateTime;
import java.math.BigDecimal;
import jakarta.persistence.Enumerated;
import jakarta.persistence.EnumType;
import jakarta.persistence.Transient;
import sg.edu.nus.iss.cats.enums.CourseDifficulty;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.PrePersist;
import jakarta.persistence.PreUpdate;
import jakarta.persistence.Table;

@Entity 
@Table (name = "course")
public class Course {
    @Id 
    @GeneratedValue (strategy = jakarta.persistence.GenerationType.IDENTITY)
    @Column (name = "course_id", nullable = false, unique = true)
    private Long courseId;

    @Column (name = "course_name", nullable = false)
    private String courseName;

    // 同一门课程只保存一个价格，所有批次共用；历史改价限制由服务层负责。
    // Store one course price shared by every batch; the service protects application history.
    @Column(name = "course_fee", nullable = false, precision = 10, scale = 2)
    private BigDecimal courseFee;

    // 返回所有批次共同使用的课程费用。
    // Return the common course fee used by every batch.
    public BigDecimal getCourseFee() { return courseFee; }

    // 金额校验集中在课程实体，分类和申请历史由服务层验证。
    // Validate the amount on Course; the service validates category and application history.
    public void setCourseFee(BigDecimal fee) {
        this.courseFee = DomainChecks.nonNegativeDecimal(fee, "Course fee");
    }

    // 所有批次共用课程的日历跨度，半天部分安排在最后一个日期。
    // Every batch shares this calendar span; any half-day portion belongs to the final date.
    @Column(name = "duration", nullable = false, precision = 10, scale = 2)
    private BigDecimal duration;

    // 返回课程统一时长。
    // Return the course-wide duration.
    public BigDecimal getDuration() { return duration; }

    // 校验时长范围与类别；内部培训允许 0.5 天递增，其他类别只能为整数。
    // Validate range and category: Internal permits half-day increments, other categories require whole days.
    public static void validateDuration(CourseCategory category, BigDecimal duration) {
        if (category == null) throw new IllegalArgumentException("Course category is required");
        if (duration == null || duration.compareTo(new BigDecimal("0.5")) < 0
                || duration.compareTo(new BigDecimal("366")) > 0
                || duration.remainder(new BigDecimal("0.5")).signum() != 0)
            throw new IllegalArgumentException("Duration must be between 0.5 and 366 days in half-day increments");
        if (category.getCategoryName() != sg.edu.nus.iss.cats.enums.CourseCategoryName.INTERNAL
                && duration.remainder(BigDecimal.ONE).signum() != 0)
            throw new IllegalArgumentException("Only Internal Training permits half-day increments");
    }

    // 同时校验并修改类别与时长，避免切换类别时短暂出现不合法的组合。
    // Validate and update category and duration atomically, avoiding an invalid intermediate combination.
    public void updateTrainingDefinition(CourseCategory category, BigDecimal duration) {
        validateDuration(category, duration);
        this.courseCategory = category;
        this.duration = duration.setScale(2);
    }

    // 修改统一时长；跨批次的历史保护由服务层执行。
    // Change the shared duration; the service protects history across batches.
    public void setDuration(BigDecimal duration) { updateTrainingDefinition(courseCategory, duration); }

    @Column(name = "description", length = 2000)
    private String description;

    @Enumerated(EnumType.STRING)
    @Column(name = "difficulty", length = 20)
    private CourseDifficulty difficulty;

    @Column(name = "standard_training_days", precision = 5, scale = 1)
    private BigDecimal standardTrainingDays;

    @Column(name = "image_storage_key", length = 100)
    private String imageStorageKey;

    @Column (name ="is_active", nullable = false)
    private Boolean isActive = true;

    @Column (name = "create_time", nullable = false, updatable = false)
    private LocalDateTime createAt;

    @Column (name = "update_time", nullable = false)
    private LocalDateTime updateAt;

    @ManyToOne (fetch = jakarta.persistence.FetchType.LAZY, optional = false) // many courses can belong to one course category, and course category is mandatory for each course
    @JoinColumn (name = "category_id", nullable = false)
    private CourseCategory courseCategory;

    @ManyToOne (fetch = jakarta.persistence.FetchType.LAZY, optional = false) // many courses can belong to one course domain, and course domain is mandatory for each course
    @JoinColumn (name = "domain_id", nullable = false)
    private CourseDomain courseDomain;

    @ManyToOne (fetch = jakarta.persistence.FetchType.LAZY,optional = false) // many courses can belong to one training provider, but training provider is not optional for each course
    @JoinColumn (name = "provider_id", nullable = false)
    private TrainingProvider trainingProvider;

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

    protected Course() {
        // Default constructor for JPA
    }

    public Course(String courseName, CourseCategory courseCategory, CourseDomain courseDomain, TrainingProvider trainingProvider, BigDecimal courseFee, BigDecimal duration)
    {
        if(courseName == null || courseName.isBlank())
        {
            throw new IllegalArgumentException("Course name cannot be null or blank");

        }
        if(courseName.length()>255)
        {
            throw new IllegalArgumentException("Course name cannot exceed 255 characters");

        }
        if(courseCategory == null)
        {
             throw new IllegalArgumentException("Course category cannot be null");

        }
        if(courseDomain == null )
        {
            throw new IllegalArgumentException("Course domain cannot be null");
        }
        if(trainingProvider == null)
        {
            throw new IllegalArgumentException("Training provider cannot be null");
        }
        setCourseFee(courseFee);
        this.courseName = courseName;
        updateTrainingDefinition(courseCategory, duration);
        this.courseDomain = courseDomain;
        this.trainingProvider = trainingProvider;
    }
    public Long getCourseId() {
        return courseId;
    }
    public String getCourseName() {
        return courseName;

    }
    public void setCourseName(String courseName) {
        if(courseName == null || courseName.isBlank())
        {

            throw new IllegalArgumentException("Course name cannot be blank");
        }
        if(courseName.length()> 255)
        {
            throw new IllegalArgumentException("Course name cannot exceed 255 characters");
        }
        this.courseName = courseName;
    }
    public Boolean getIsActive() {
        return isActive;
    }
    public LocalDateTime getCreateAt() {
        return createAt;
    }
    public LocalDateTime getUpdateAt() {
        return updateAt;
    }
    public CourseCategory getCourseCategory() {
        
        return courseCategory;
    }
    public void setCourseCategory(CourseCategory courseCategory) 
    {
        if(courseCategory == null)
        {
            throw new IllegalArgumentException("Course category cannot be null");
        }
        updateTrainingDefinition(courseCategory, duration);
    }
    public CourseDomain getCourseDomain() {
        
        return courseDomain;
    }
    public void setCourseDomain(CourseDomain courseDomain) {
        if(courseDomain == null)
        {
            throw new IllegalArgumentException("Course domain cannot be null");
        }
        this.courseDomain = courseDomain;
    }
    public TrainingProvider getTrainingProvider() {
        return trainingProvider;
    }
    public void setTrainingProvider(TrainingProvider trainingProvider) {
        if(trainingProvider == null)
        {
            throw new IllegalArgumentException("Training provider cannot be null");
        }
        this.trainingProvider = trainingProvider;
    }
    public void activate()
    {
        this.isActive = true;
    }
    public void deactivate()
    {
        this.isActive = false;
    }

    // 一次验证全部展示字段，旧课程在管理员补充之前允许没有评级。
    // Validate all presentation fields together; legacy courses remain unrated until Admin supplies them.
    public void updatePresentation(String description, CourseDifficulty difficulty, BigDecimal days) {
        if (description != null && description.length() > 2000)
            throw new IllegalArgumentException("Description cannot exceed 2,000 characters");
        if ((difficulty == null) != (days == null))
            throw new IllegalArgumentException("Difficulty and standard training days must be provided together");
        if (days != null && (days.compareTo(new BigDecimal("0.5")) < 0
                || days.compareTo(new BigDecimal("366")) > 0
                || days.remainder(new BigDecimal("0.5")).signum() != 0))
            throw new IllegalArgumentException("Standard training days must be 0.5 to 366 in half-day increments");
        this.description = description == null || description.isBlank() ? null : description.strip();
        this.difficulty = difficulty;
        this.standardTrainingDays = days;
    }

    // 返回课程简介，完整内容在详情中显示。
    // Return the description for the complete detail view.
    public String getDescription() { return description; }

    // 返回管理员设置的难度。
    // Return the difficulty assigned by Admin.
    public CourseDifficulty getDifficulty() { return difficulty; }

    // 返回评级用的标准天数，不替代批次实际扣减天数。
    // Return rating days without replacing the actual days charged for a batch.
    public BigDecimal getStandardTrainingDays() { return standardTrainingDays; }

    // 按难度分加时长分减一计算宝石；缺少依据时不虚构评级。
    // Derive gems as difficulty plus duration minus one; never invent a rating without its inputs.
    @Transient
    public Integer getGemCount() {
        if (difficulty == null || standardTrainingDays == null) return null;
        int difficultyScore = switch (difficulty) { case BASIC -> 1; case INTERMEDIATE -> 2; case ADVANCED -> 3; };
        int durationScore = standardTrainingDays.compareTo(BigDecimal.ONE) <= 0 ? 1
                : standardTrainingDays.compareTo(new BigDecimal("3")) <= 0 ? 2 : 3;
        return difficultyScore + durationScore - 1;
    }

    // 返回受控存储标识，不将用户文件路径用作公开地址。
    // Return the controlled storage key rather than a user-supplied file path.
    public String getImageStorageKey() { return imageStorageKey; }

    // 只接受服务生成的 PNG 文件标识；null 表示恢复默认封面。
    // Accept only a service-generated PNG key; null restores the default cover.
    public void setImageStorageKey(String key) {
        if (key != null && !key.matches("[0-9a-f-]{36}\\.png"))
            throw new IllegalArgumentException("Invalid course image key");
        imageStorageKey = key;
    }
}
