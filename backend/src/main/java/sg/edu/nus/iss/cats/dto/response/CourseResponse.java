package sg.edu.nus.iss.cats.dto.response;

import com.fasterxml.jackson.annotation.JsonProperty;
import sg.edu.nus.iss.cats.support.BusinessNumber;
import sg.edu.nus.iss.cats.entity.Course;
import java.util.ArrayList;
import java.util.List;
import java.time.*;

// 返回公开字段，不直接序列化 JPA 实体或关联对象图。
// Expose selected fields without serializing JPA entities or their object graphs.
public record CourseResponse(
    Long courseId, 
    String courseName, 
    Long categoryId, 
    Long domainId, 
    Long providerId, 
    Boolean active, 
    LocalDateTime createdAt, 
    LocalDateTime updatedAt,
    String description,
    sg.edu.nus.iss.cats.enums.CourseDifficulty difficulty,
    java.math.BigDecimal standardTrainingDays,
    Integer gemCount,
    String imageUrl,
    java.math.BigDecimal courseFee,
    java.math.BigDecimal duration
) {
    // 将实体的公开字段转换为响应，不访问关联对象的非 ID 属性。
    // Map public entity fields to a response without reading non-ID properties of associated objects.
    public static CourseResponse from(Course item) {
        return new CourseResponse(item.getCourseId(), item.getCourseName(), item.getCourseCategory().getCategoryId(),
            item.getCourseDomain().getDomainId(), item.getTrainingProvider().getProviderId(),
            item.getIsActive(), item.getCreateAt(), item.getUpdateAt(), item.getDescription(),
            item.getDifficulty(), item.getStandardTrainingDays(), item.getGemCount(),
            item.getImageStorageKey() == null ? null : "/api/courses/" + item.getCourseId() + "/image?v=" + item.getImageStorageKey(), item.getCourseFee(), item.getDuration());
    }

    // 用普通循环转换列表，不使用 lambda，也不返回实体集合。
    // Convert the list with a regular loop, without lambdas or entity collections in the response.
    public static List<CourseResponse> fromList(List<Course> items) {
        List<CourseResponse> responses = new ArrayList<>();
        for (Course item : items) {
            responses.add(from(item));
        }
        return responses;
    }

    // 根据主键返回课程编号，不增加数据库字段。
    // Derive the course number from its key without adding a database column.
    @JsonProperty("courseCode")
    public String courseCode() { return BusinessNumber.course(courseId); }
}
