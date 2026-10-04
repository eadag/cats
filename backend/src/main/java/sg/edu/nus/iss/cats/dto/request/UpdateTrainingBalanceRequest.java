package sg.edu.nus.iss.cats.dto.request;

import jakarta.validation.constraints.*;
import java.math.BigDecimal;

// 接收管理员调整后的资金余额和剩余天数。
// Accept the remaining money and days set by an admin.
public record UpdateTrainingBalanceRequest(
    @NotNull @DecimalMin("0.00") @Digits(integer = 8, fraction = 2) BigDecimal remainingBalance,
    @NotNull @DecimalMin("0.00") @Digits(integer = 8, fraction = 2) BigDecimal remainingDays
) {}
