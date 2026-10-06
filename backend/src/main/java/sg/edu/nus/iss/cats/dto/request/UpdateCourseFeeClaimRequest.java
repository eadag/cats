package sg.edu.nus.iss.cats.dto.request;

import java.math.BigDecimal;
import jakarta.validation.constraints.*;

// 编辑仅接收金额和显示版本，不能更换归属或课程。
// Accept only the amount and displayed version; ownership and the course cannot change.
public record UpdateCourseFeeClaimRequest(
    @NotNull @DecimalMin(value = "0.00", inclusive = false) @Digits(integer = 8, fraction = 2) BigDecimal claimAmount,
    @NotNull @PositiveOrZero Integer expectedVersion
) {}
