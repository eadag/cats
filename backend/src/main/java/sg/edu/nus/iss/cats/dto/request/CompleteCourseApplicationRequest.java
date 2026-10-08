package sg.edu.nus.iss.cats.dto.request;

import jakarta.validation.constraints.*;

// 接收必填培训心得、整数满意度和预期版本号。
// Accept required feedback, an integer satisfaction score and the expected version.
public record CompleteCourseApplicationRequest(
    @NotBlank @Size(max = 255) String experienceComments,
    @NotNull @DecimalMin("1") @DecimalMax("5") @Digits(integer = 1, fraction = 0) java.math.BigDecimal satisfactionRating,
    @NotNull @PositiveOrZero Integer expectedVersion
) {}
