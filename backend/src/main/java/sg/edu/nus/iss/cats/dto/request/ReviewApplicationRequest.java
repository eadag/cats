package sg.edu.nus.iss.cats.dto.request;

import jakarta.validation.constraints.*;

// 接收审批意见及预期版本；审批人和审批时间由后端确定。
// Accept a review comment and expected version; the server supplies the reviewer and review time.
public record ReviewApplicationRequest(
    @NotBlank @Size(max = 255) String reviewComment,
    @NotNull @PositiveOrZero Integer expectedVersion
) {}
