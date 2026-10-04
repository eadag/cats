package sg.edu.nus.iss.cats.dto.request;

import jakarta.validation.constraints.*;
import sg.edu.nus.iss.cats.enums.CourseDomainName;

// 接收领域代码和固定枚举名称；启停由独立接口处理。
// Accept a domain code and enum name; activation uses separate endpoints.
public record CourseDomainRequest(
    @NotBlank @Size(max = 255) String domainCode,
    @NotNull CourseDomainName domainName
) {}
