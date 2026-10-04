package sg.edu.nus.iss.cats.dto.response;

import sg.edu.nus.iss.cats.entity.CourseBatch;
import java.util.ArrayList;
import java.util.List;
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
    BigDecimal courseFee, 
    LocalDateTime createdAt, 
    LocalDateTime updatedAt
) {
    // 将实体的公开字段转换为响应，不访问关联对象的非 ID 属性。
    // Map public entity fields to a response without reading non-ID properties of associated objects.
    public static CourseBatchResponse from(CourseBatch item) {
        return new CourseBatchResponse(item.getBatchId(), item.getCourse().getCourseId(), item.getBatchStatus(), item.getStartDate(),
            item.getStartTime(), item.getDuration(), item.getCourseFee(), item.getCreateAt(), item.getUpdateAt());
    }

    // 用普通循环转换列表，不使用 lambda，也不返回实体集合。
    // Convert the list with a regular loop, without lambdas or entity collections in the response.
    public static List<CourseBatchResponse> fromList(List<CourseBatch> items) {
        List<CourseBatchResponse> responses = new ArrayList<>();
        for (CourseBatch item : items) {
            responses.add(from(item));
        }
        return responses;
    }
}
