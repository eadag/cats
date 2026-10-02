package sg.edu.nus.iss.cats.entity;

import java.time.LocalDateTime;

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

    public Course(String courseName, CourseCategory courseCategory, CourseDomain courseDomain, TrainingProvider trainingProvider) 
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
        this.courseName = courseName;
        this.courseCategory = courseCategory;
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
        this.courseCategory = courseCategory;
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
}
