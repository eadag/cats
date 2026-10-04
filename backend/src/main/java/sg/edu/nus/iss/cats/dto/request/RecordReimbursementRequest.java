package sg.edu.nus.iss.cats.dto.request;

import jakarta.validation.constraints.*;
import java.time.LocalDate;
import java.time.LocalDateTime;

// 接收管理员登记的实际支付时间。
// Accept the actual payment time recorded by an admin.
public record RecordReimbursementRequest(
    @NotNull LocalDateTime paymentTime
) {}
