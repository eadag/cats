package sg.edu.nus.iss.cats.dto.request;

import jakarta.validation.constraints.*;

// 撤回使用用户当前看到的记录版本。
// Withdraw using the record version currently displayed to the user.
public record WithdrawCourseFeeClaimRequest(@NotNull @PositiveOrZero Integer expectedVersion) {}
