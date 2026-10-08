package sg.edu.nus.iss.cats.dto.request;

import jakarta.validation.constraints.*;

// 接收课程资料及已存在的分类、领域和机构 ID。
// Accept course details and existing category, domain and provider IDs.
public record CourseRequest(
    @NotBlank @Size(max = 255) String courseName,
    @NotNull @Positive Long categoryId,
    @NotNull @Positive Long domainId,
    @NotNull @Positive Long providerId,
    @NotNull @DecimalMin("0.00") @Digits(integer = 8, fraction = 2) java.math.BigDecimal courseFee,
    @Size(max = 2000) String description,
    sg.edu.nus.iss.cats.enums.CourseDifficulty difficulty,
    @DecimalMin("0.5") @DecimalMax("366") java.math.BigDecimal standardTrainingDays,
    @NotNull @DecimalMin("0.5") @DecimalMax("366") @Digits(integer = 3, fraction = 2) java.math.BigDecimal duration
) {}
