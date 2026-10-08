package sg.edu.nus.iss.cats.dto.request;

import jakarta.validation.constraints.*;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalTime;

// 接收批次安排；时长由 Course 统一提供。
// Accept a batch schedule; duration comes from the parent Course.
public record CourseBatchRequest(
    @NotNull LocalDate startDate,
    @NotNull LocalTime startTime,
    @NotNull @Positive Integer batchSize
) {}
