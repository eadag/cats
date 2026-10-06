package sg.edu.nus.iss.cats.dto.request;

import jakarta.validation.constraints.*;

// 接收申请理由、选填交接内容和版本号；省略、null 或空白交接内容均表示清空。
// Accept justification, optional work coverage and version; omitted, null or blank coverage clears it.
public record UpdateCourseApplicationRequest(
    @NotBlank @Size(max = 255) String justification,
    @Size(max = 1000) String dissemination,
    @NotNull @PositiveOrZero Integer expectedVersion
) {}
