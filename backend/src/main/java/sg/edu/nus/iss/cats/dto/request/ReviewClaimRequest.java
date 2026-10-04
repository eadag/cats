package sg.edu.nus.iss.cats.dto.request;

import jakarta.validation.constraints.*;

// 接收经理的报销审批意见或拒绝原因。
// Accept a manager's claim review comment or rejection reason.
public record ReviewClaimRequest(
    @NotBlank @Size(max = 255) String reviewComment
) {}
