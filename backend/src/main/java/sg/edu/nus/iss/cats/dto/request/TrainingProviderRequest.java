package sg.edu.nus.iss.cats.dto.request;

import jakarta.validation.constraints.*;

// 接收培训机构名称和联系资料。
// Accept a training provider name and contact details.
public record TrainingProviderRequest(
    @NotBlank @Size(max = 255) String providerName,
    @NotBlank @Email @Size(max = 255) String contactEmail,
    @NotBlank @Size(max = 255) String contactPhone,
    @NotBlank @Size(max = 255) String website
) {}
