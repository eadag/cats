package sg.edu.nus.iss.cats.dto.response;

import com.fasterxml.jackson.annotation.JsonProperty;
import sg.edu.nus.iss.cats.support.BusinessNumber;
import sg.edu.nus.iss.cats.entity.CourseFeeClaim;
import java.util.ArrayList;
import java.util.List;
import java.math.BigDecimal;
import java.time.*;
import sg.edu.nus.iss.cats.enums.ClaimStatus;

// 返回公开字段，不直接序列化 JPA 实体或关联对象图。
// Expose selected fields without serializing JPA entities or their object graphs.
public record CourseFeeClaimResponse(
    Long claimId,
    Long applicationId, 
    BigDecimal claimAmount, 
    ClaimStatus status, 
    LocalDateTime submittedAt, 
    Long reviewedBy, 
    String reviewComment, 
    LocalDateTime reviewedAt, 
    LocalDateTime reimbursedAt, 
    LocalDateTime updatedAt,
    Integer version
) {
    // 将实体的公开字段转换为响应，不访问关联对象的非 ID 属性。
    // Map public entity fields to a response without reading non-ID properties of associated objects.
    public static CourseFeeClaimResponse from(CourseFeeClaim item) {
        return new CourseFeeClaimResponse(item.getClaimId(), item.getCourseApplication().getApplicationId(), item.getClaimAmount(),
            item.getStatus(), item.getSubmittedAt(),
            item.getReviewedBy() == null ? null : item.getReviewedBy().getEmployeeId(),
            item.getReviewComment(), item.getReviewedAt(), item.getReimbursedAt(), item.getUpdatedAt(), item.getVersion());
    }

    // 用普通循环转换列表，不使用 lambda，也不返回实体集合。
    // Convert the list with a regular loop, without lambdas or entity collections in the response.
    public static List<CourseFeeClaimResponse> fromList(List<CourseFeeClaim> items) {
        List<CourseFeeClaimResponse> responses = new ArrayList<>();
        for (CourseFeeClaim item : items) {
            responses.add(from(item));
        }
        return responses;
    }


    // 根据主键返回申请编号，不增加数据库字段。
    // Derive the application number from its key without adding a database column.
    @JsonProperty("applicationNumber")
    public String applicationNumber() { return BusinessNumber.application(applicationId); }

    // 根据主键返回报销编号，不增加数据库字段。
    // Derive the claim number from its key without adding a database column.
    @JsonProperty("claimNumber")
    public String claimNumber() { return BusinessNumber.claim(claimId); }
}
