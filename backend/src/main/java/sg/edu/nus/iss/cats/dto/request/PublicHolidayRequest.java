package sg.edu.nus.iss.cats.dto.request;

import jakarta.validation.constraints.*;
import java.time.LocalDate;

// 接收公共假期名称、开始日期和日历天数。
// Accept a public holiday name, start date and calendar duration.
public record PublicHolidayRequest(
    @NotBlank @Size(max = 255) String holidayName,
    @NotNull LocalDate holidayStartDate,
    @NotNull @Positive Integer holidayDuration
) {}
