package sg.edu.nus.iss.cats.exception;

import java.io.IOException;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.Map;
import jakarta.persistence.EntityNotFoundException;
import jakarta.persistence.OptimisticLockException;
import org.springframework.context.MessageSourceResolvable;
import org.springframework.dao.ConcurrencyFailureException;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.*;
import org.springframework.validation.FieldError;
import org.springframework.validation.method.ParameterValidationResult;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.context.request.ServletWebRequest;
import org.springframework.web.context.request.WebRequest;
import org.springframework.web.method.annotation.HandlerMethodValidationException;
import org.springframework.web.multipart.MultipartException;
import org.springframework.web.servlet.mvc.method.annotation.ResponseEntityExceptionHandler;
import sg.edu.nus.iss.cats.dto.response.ApiErrorResponse;

// 统一 HTTP 错误响应，保留框架的状态码和响应头，不把堆栈或 SQL 返回给前端。
// Normalize HTTP errors while preserving framework statuses and headers, without exposing stacks or SQL.
@RestControllerAdvice
public class GlobalExceptionHandler extends ResponseEntityExceptionHandler {
    // 返回 DTO 字段校验提示，但不回传 rejectedValue，尤其避免泄露密码。
    // Return DTO validation messages without rejected values, especially passwords.
    @Override
    protected ResponseEntity<Object> handleMethodArgumentNotValid(MethodArgumentNotValidException error,
            HttpHeaders headers, HttpStatusCode status, WebRequest request) {
        Map<String, String> fields = new LinkedHashMap<>();
        for (FieldError field : error.getBindingResult().getFieldErrors()) {
            fields.putIfAbsent(field.getField(), field.getDefaultMessage() == null ? "Invalid value" : field.getDefaultMessage());
        }
        return createResponseEntity(errorBody(status, "Request validation failed", request, fields), headers, status, request);
    }

    // 处理路径和查询参数校验；不把实际参数值放进错误响应。
    // Handle path and query validation without including the actual argument values.
    @Override
    protected ResponseEntity<Object> handleHandlerMethodValidationException(HandlerMethodValidationException error,
            HttpHeaders headers, HttpStatusCode status, WebRequest request) {
        Map<String, String> fields = new LinkedHashMap<>();
        if (!error.isForReturnValue()) {
            for (ParameterValidationResult result : error.getParameterValidationResults()) {
                String name = result.getMethodParameter().getParameterName();
                if (name == null) name = "parameter";
                for (MessageSourceResolvable message : result.getResolvableErrors()) {
                    fields.putIfAbsent(name, message.getDefaultMessage() == null ? "Invalid value" : message.getDefaultMessage());
                }
            }
        }
        return createResponseEntity(errorBody(status, safeMessage(status), request, fields), headers, status, request);
    }

    // 查不到业务记录时返回 404。
    // Return 404 when a business record does not exist.
    @ExceptionHandler(EntityNotFoundException.class)
    public ResponseEntity<Object> handleNotFound(EntityNotFoundException error, WebRequest request) {
        return respond(HttpStatus.NOT_FOUND, error.getMessage(), request);
    }

    // 没有有效登录会话时返回 401，供 Angular 提示用户重新登录。
    // Return 401 when there is no valid login session so Angular can request sign-in.
    @ExceptionHandler(AuthenticationRequiredException.class)
    public ResponseEntity<Object> handleAuthenticationRequired(AuthenticationRequiredException error, WebRequest request) {
        // 停用或失效的身份返回 401，并销毁本次请求携带的旧会话。
        // Return 401 for inactive or invalid identities and invalidate the session supplied by this request.
        if (request instanceof ServletWebRequest servletRequest) {
            jakarta.servlet.http.HttpSession session = servletRequest.getRequest().getSession(false);
            if (session != null) {
                try { session.invalidate(); }
                catch (IllegalStateException ignored) {
                    // 另一请求已经退出该会话，无需重复处理。
                    // Another request already invalidated the session; no further action is needed.
                }
            }
        }
        return respond(HttpStatus.UNAUTHORIZED, error.getMessage(), request);
    }

    // 登录凭证正确但账号停用时返回 403 和专门提示；普通权限错误仍使用原处理。
    // Return 403 with the inactive-account message for verified login credentials; preserve normal permission-error handling.
    @ExceptionHandler(AccountInactiveException.class)
    public ResponseEntity<Object> handleAccountInactive(AccountInactiveException error, WebRequest request) {
        return respond(HttpStatus.FORBIDDEN, error.getMessage(), request);
    }

    // 员工已登录但没有操作权限时返回 403，保留现有业务权限检查。
    // Return 403 when a signed-in employee lacks permission, preserving existing business authorization.
    @ExceptionHandler(SecurityException.class)
    public ResponseEntity<Object> handleAccessDenied(SecurityException error, WebRequest request) {
        return respond(HttpStatus.FORBIDDEN, "Access denied", request);
    }

    // 业务输入或 multipart 格式无效时返回 400。
    // Return 400 for invalid business input or malformed multipart data.
    @ExceptionHandler({IllegalArgumentException.class, MultipartException.class})
    public ResponseEntity<Object> handleInvalidInput(Exception error, WebRequest request) {
        String message = "Invalid request";
        if (error instanceof IllegalArgumentException) message = error.getMessage();
        return respond(HttpStatus.BAD_REQUEST, message, request);
    }

    // 状态流转冲突返回 409；底层文件 I/O 故障属于服务端错误。
    // Return 409 for invalid state transitions; underlying file I/O failures are server errors.
    @ExceptionHandler(IllegalStateException.class)
    public ResponseEntity<Object> handleInvalidState(IllegalStateException error, WebRequest request) {
        if (error.getCause() instanceof IOException) {
            return handleUnexpected(error, request);
        }
        return respond(HttpStatus.CONFLICT, error.getMessage(), request);
    }

    // 版本不一致或数据库并发冲突时要求前端重新读取记录。
    // Ask the client to reload after a version mismatch or database concurrency conflict.
    @ExceptionHandler({OptimisticLockException.class, ConcurrencyFailureException.class})
    public ResponseEntity<Object> handleConcurrency(Exception error, WebRequest request) {
        return respond(HttpStatus.CONFLICT, "The record changed. Reload it before retrying.", request);
    }

    // 唯一键或关联约束冲突返回 409，不暴露数据库异常中的 SQL。
    // Return 409 for integrity conflicts without exposing SQL from database exceptions.
    @ExceptionHandler(DataIntegrityViolationException.class)
    public ResponseEntity<Object> handleIntegrity(DataIntegrityViolationException error, WebRequest request) {
        return respond(HttpStatus.CONFLICT, "The change conflicts with existing data", request);
    }

    // 未预期错误只在服务器记录堆栈，前端收到通用 500 提示。
    // Log unexpected failures on the server and return a generic 500 message to the client.
    @ExceptionHandler(Exception.class)
    public ResponseEntity<Object> handleUnexpected(Exception error, WebRequest request) {
        logger.error("Unexpected API failure", error);
        return respond(HttpStatus.INTERNAL_SERVER_ERROR, "An unexpected server error occurred", request);
    }

    // 统一框架错误格式，保留 405、413、415 等原状态码及 Allow 等响应头。
    // Normalize framework errors while preserving statuses such as 405, 413 and 415 and headers such as Allow.
    @Override
    protected ResponseEntity<Object> createResponseEntity(Object body, HttpHeaders headers,
            HttpStatusCode status, WebRequest request) {
        Object response = body;
        if (!(body instanceof ApiErrorResponse)) {
            response = errorBody(status, safeMessage(status), request, Map.of());
        }
        return new ResponseEntity<>(response, headers, status);
    }

    // 用业务异常的 HTTP 状态生成统一响应。
    // Build a consistent response for a business exception's HTTP status.
    private ResponseEntity<Object> respond(HttpStatus status, String message, WebRequest request) {
        return createResponseEntity(errorBody(status, message, request, Map.of()), new HttpHeaders(), status, request);
    }

    // 错误中只包含请求路径，不包含可能含敏感内容的查询字符串。
    // Include only the request path, not a query string that may contain sensitive data.
    private ApiErrorResponse errorBody(HttpStatusCode status, String message, WebRequest request, Map<String, String> fields) {
        String path = "";
        if (request instanceof ServletWebRequest servletRequest) {
            path = servletRequest.getRequest().getRequestURI();
        }
        return new ApiErrorResponse(Instant.now(), status.value(), message, path, fields);
    }

    // 用固定消息说明常见协议错误，不直接复述 JSON 解析器的原始错误内容。
    // Describe protocol errors with fixed messages instead of echoing raw JSON parser details.
    private String safeMessage(HttpStatusCode status) {
        return switch (status.value()) {
            case 400 -> "Invalid request body, parameter or file part";
            case 404 -> "Resource not found";
            case 405 -> "HTTP method not allowed";
            case 406 -> "Requested response format is not supported";
            case 413 -> "Upload exceeds the configured size limit";
            case 415 -> "Content type is not supported";
            default -> "The request could not be processed";
        };
    }
}
