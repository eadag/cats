package sg.edu.nus.iss.cats.dto.request;

import jakarta.validation.constraints.*;

// 接收批次 ID 和申请理由；申请人由服务端当前身份确定。
// Accept a batch ID and justification; the server determines the applicant.
public record SubmitCourseApplicationRequest(
    @NotNull @Positive Long batchId,
    @NotBlank @Size(max = 255) String justification
) {}
