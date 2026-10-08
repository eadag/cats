package sg.edu.nus.iss.cats.dto.request;

import jakarta.validation.constraints.*;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalTime;

// 接收批次安排；duration 为日历跨度，业务限制由 Service 检查。
// Accept a batch schedule; duration is a calendar span validated by the service.
public record CourseBatchRequest(
    @NotNull LocalDate startDate,
    @NotNull LocalTime startTime,
    @NotNull @DecimalMin(value = "0.00", inclusive = false) @Digits(integer = 8, fraction = 2) BigDecimal duration,
    @NotNull @DecimalMin("0.00") @Digits(integer = 8, fraction = 2) BigDecimal courseFee,
    @NotNull @Positive Integer batchSize
) {}
