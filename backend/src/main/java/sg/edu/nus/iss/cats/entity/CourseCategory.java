package sg.edu.nus.iss.cats.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import sg.edu.nus.iss.cats.enums.CourseCategoryName;


@Entity 
@Table (name = "course_category")
public class CourseCategory {
    @Id 
    @GeneratedValue (strategy = jakarta.persistence.GenerationType.IDENTITY)
    @Column (name = "category_id", nullable = false, unique = true)
    private Long categoryId;

    @Enumerated (EnumType.STRING)
    @Column (name = "category_name", nullable = false, unique = true)
    private CourseCategoryName categoryName;

    @Column (name = "category_code", nullable = false, unique = true)
    private String categoryCode;

    protected CourseCategory() {
        // Default constructor for JPA
    }
    public CourseCategory(CourseCategoryName categoryName, String categoryCode) {
        if(categoryName == null)
        {
            throw new IllegalArgumentException("Course category name cannot be null");
        }
        if(categoryCode == null || categoryCode.isBlank())
        {
            throw new IllegalArgumentException("Category code cannot be blank");
        }
        if(categoryCode.length()> 255)
        {
            throw new IllegalArgumentException("Category code cannot exceed 255 characters");
        }
        this.categoryName = categoryName;
        this.categoryCode = categoryCode;
    }
    public Long getCategoryId() {
        return categoryId;
    }
    public CourseCategoryName getCategoryName() {
        return categoryName;
    }
    public void setCategoryName(CourseCategoryName categoryName) 
    {
        if(categoryName == null)
        {
            throw new IllegalArgumentException("Category name cannot be null");
        }
        this.categoryName = categoryName;
    }
    public String getCategoryCode() {
        return categoryCode;
    }
    public void setCategoryCode(String categoryCode) {
        this.categoryCode = DomainChecks.requiredText(categoryCode, "Category code", 255);
    }
}
