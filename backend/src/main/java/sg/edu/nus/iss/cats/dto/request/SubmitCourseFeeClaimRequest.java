package sg.edu.nus.iss.cats.dto.request;

import jakarta.validation.constraints.*;
import java.math.BigDecimal;

// 接收 multipart 请求中的报销 JSON；收据及结业证明作为独立文件部分上传。
// Accept claim JSON within a multipart request; receipt and certificate are separate file parts.
public record SubmitCourseFeeClaimRequest(
    @NotNull @Positive Long applicationId,
    @NotNull @DecimalMin(value = "0.00", inclusive = false) @Digits(integer = 8, fraction = 2) BigDecimal claimAmount,
    @NotNull @AssertTrue Boolean personallyPaid
) {}
