package sg.edu.nus.iss.cats.dto.request;

import jakarta.validation.constraints.*;

// 接收新的申请理由和客户端最后读取的版本号。
// Accept updated justification and the version last read by the client.
public record UpdateCourseApplicationRequest(
    @NotBlank @Size(max = 255) String justification,
    @NotNull @PositiveOrZero Integer expectedVersion
) {}
