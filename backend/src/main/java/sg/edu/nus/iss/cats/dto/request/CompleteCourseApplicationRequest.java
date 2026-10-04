package sg.edu.nus.iss.cats.dto.request;

import jakarta.validation.constraints.*;

// 接收培训心得和预期版本号。
// Accept training feedback and the expected version.
public record CompleteCourseApplicationRequest(
    @NotBlank @Size(max = 255) String experienceComments,
    @NotNull @PositiveOrZero Integer expectedVersion
) {}
