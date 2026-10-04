package sg.edu.nus.iss.cats.dto.request;

import jakarta.validation.constraints.*;
import java.math.BigDecimal;

// 接收职位分类及其默认年度资金和天数额度。
// Accept a designation and its default annual money and day entitlements.
public record DesignationRequest(
    @NotBlank @Size(max = 255) String designationName,
    @NotNull @DecimalMin("0.00") @Digits(integer = 8, fraction = 2) BigDecimal annualEntitledBudget,
    @NotNull @DecimalMin("0.00") @Digits(integer = 8, fraction = 2) BigDecimal annualEntitledDays
) {}
