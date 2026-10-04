package sg.edu.nus.iss.cats.dto.response;

import java.time.Instant;
import java.util.Map;

// 统一错误格式；字段错误只包含字段名和提示，不回传输入值、密码或数据库详情。
// Use one error format without echoing rejected values, passwords or database details.
public record ApiErrorResponse(
    Instant timestamp,
    int status,
    String message,
    String path,
    Map<String, String> fieldErrors
) {}
