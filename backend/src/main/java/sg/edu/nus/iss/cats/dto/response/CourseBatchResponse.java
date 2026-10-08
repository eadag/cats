package sg.edu.nus.iss.cats.dto.response;

import com.fasterxml.jackson.annotation.JsonProperty;
import sg.edu.nus.iss.cats.support.BusinessNumber;
import sg.edu.nus.iss.cats.entity.CourseBatch;
import java.math.BigDecimal;
import java.time.*;
import sg.edu.nus.iss.cats.enums.CourseBatchStatus;

// 返回公开字段，不直接序列化 JPA 实体或关联对象图。
// Expose selected fields without serializing JPA entities or their object graphs.
public record CourseBatchResponse(
    Long batchId, 
    Long courseId, 
    CourseBatchStatus batchStatus, 
    LocalDate startDate, 
    LocalTime startTime, 
    BigDecimal duration,
    BigDecimal trainingDays,
    BigDecimal courseFee,
    Integer batchSize,
    long enrolledCount,
    LocalDateTime createdAt, 
    LocalDateTime updatedAt
) {
    // 将实体字段及 Service 计算的实际培训天数转换为响应。
    // Map entity fields and actual training days calculated by the service to a response.
    public static CourseBatchResponse from(CourseBatch item, BigDecimal trainingDays, long enrolledCount) {
        return new CourseBatchResponse(item.getBatchId(), item.getCourse().getCourseId(), item.getBatchStatus(), item.getStartDate(),
            item.getStartTime(), item.getDuration(), trainingDays, item.getCourseFee(), item.getBatchSize(), enrolledCount, item.getCreateAt(), item.getUpdateAt());
    }


    // 根据主键返回课程编号，不增加数据库字段。
    // Derive the course number from its key without adding a database column.
    @JsonProperty("courseCode")
    public String courseCode() { return BusinessNumber.course(courseId); }
}
