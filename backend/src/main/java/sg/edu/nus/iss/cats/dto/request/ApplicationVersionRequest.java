package sg.edu.nus.iss.cats.dto.request;

import jakarta.validation.constraints.*;

// 撤回或取消时携带预期版本，防止覆盖其他人的更新。
// Supply the expected version for withdrawal or cancellation to prevent overwriting changes.
public record ApplicationVersionRequest(
    @NotNull @PositiveOrZero Integer expectedVersion
) {}
