package sg.edu.nus.iss.cats.dto.request;

import jakarta.validation.constraints.*;

// 接收经理的报销审批意见及页面版本，防止审批未查看过的新金额或附件。
// Accept the review comment and displayed version to prevent reviewing unseen amount or evidence changes.
public record ReviewClaimRequest(
    @NotBlank @Size(max = 255) String reviewComment,
    @NotNull @PositiveOrZero Integer expectedVersion
) {}
