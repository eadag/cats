package sg.edu.nus.iss.cats.dto.request;

import jakarta.validation.constraints.*;

// 接收直属经理 ID；null 表示清空汇报关系。
// Accept a direct manager ID; null clears the reporting relationship.
public record ReportingManagerRequest(
    @Positive Long reportingManagerId
) {}
