package sg.edu.nus.iss.cats.dto.response;

import com.fasterxml.jackson.annotation.JsonProperty;
import sg.edu.nus.iss.cats.support.BusinessNumber;
import sg.edu.nus.iss.cats.entity.CourseApplication;
import java.util.ArrayList;
import java.util.List;
import java.time.*;
import sg.edu.nus.iss.cats.enums.ApplicationStatus;

// 返回公开字段，不直接序列化 JPA 实体或关联对象图。
// Expose selected fields without serializing JPA entities or their object graphs.
public record CourseApplicationResponse(
    Long applicationId,
    Long employeeId, 
    Long batchId, 
    String justification,
    String dissemination,
    ApplicationStatus applicationStatus, 
    Long reviewedBy, 
    String reviewComment, 
    LocalDateTime reviewedAt, 
    String experienceComments,
    Integer satisfactionRating,
    LocalDateTime completedAt, 
    LocalDateTime submittedAt, 
    LocalDateTime updatedAt, 
    Integer version
) {
    // 将实体的公开字段转换为响应，不访问关联对象的非 ID 属性。
    // Map public entity fields to a response without reading non-ID properties of associated objects.
    public static CourseApplicationResponse from(CourseApplication item) {
        return new CourseApplicationResponse(item.getApplicationId(), item.getTrainingBalance().getEmployeeId(), item.getCourseBatch().getBatchId(),
            item.getJustification(), item.getDissemination(), item.getApplicationStatus(),
            item.getReviewedBy() == null ? null : item.getReviewedBy().getEmployeeId(),
            item.getReviewComment(), item.getReviewAt(), item.getExperienceComment(), item.getSatisfactionRating(), item.getCompletedAt(),
            item.getSubmittedAt(), item.getUpdatedAt(), item.getVersion());
    }

    // 用普通循环转换列表，不使用 lambda，也不返回实体集合。
    // Convert the list with a regular loop, without lambdas or entity collections in the response.
    public static List<CourseApplicationResponse> fromList(List<CourseApplication> items) {
        List<CourseApplicationResponse> responses = new ArrayList<>();
        for (CourseApplication item : items) {
            responses.add(from(item));
        }
        return responses;
    }


    // 根据主键返回申请编号，不增加数据库字段。
    // Derive the application number from its key without adding a database column.
    @JsonProperty("applicationNumber")
    public String applicationNumber() { return BusinessNumber.application(applicationId); }

    // 展示员工编号，关联查询继续使用数字主键。
    // Expose the employee number while keeping numeric keys for associations.
    @JsonProperty("employeeNumber")
    public String employeeNumber() { return BusinessNumber.employee(employeeId); }
}
