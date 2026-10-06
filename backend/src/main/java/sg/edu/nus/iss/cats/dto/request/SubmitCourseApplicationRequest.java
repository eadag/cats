package sg.edu.nus.iss.cats.dto.request;

import jakarta.validation.constraints.*;

// 接收批次、申请理由和选填交接内容；申请人由服务端当前身份确定。
// Accept the batch, justification and optional work coverage; the server determines the applicant.
public record SubmitCourseApplicationRequest(
    @NotNull @Positive Long batchId,
    @NotBlank @Size(max = 255) String justification,
    @Size(max = 1000) String dissemination
) {}
