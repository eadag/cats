package sg.edu.nus.iss.cats.controller;

import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.net.URI;
import java.time.*;
import java.util.*;
import org.springframework.http.*;
import org.springframework.web.bind.annotation.*;
import sg.edu.nus.iss.cats.service.*;
import sg.edu.nus.iss.cats.dto.request.*;
import sg.edu.nus.iss.cats.dto.response.*;
import sg.edu.nus.iss.cats.enums.*;

// 接收 HTTP 请求，调用 Service，并返回 DTO；业务权限和事务由 Service 负责。
// Accept HTTP requests, delegate to the service and return DTOs; the service owns permissions and transactions.
@RestController
@RequestMapping("/api/training-providers")
public class TrainingProviderController {
    private final TrainingProviderService service;

    // 通过构造器注入业务服务及所需的 Web 辅助组件。
    // Inject the business service and required web helpers through the constructor.
    public TrainingProviderController(TrainingProviderService service) {
        this.service = service;
    }

    // 默认查看启用机构；includeInactive=true 时由 Service 要求管理员权限。
    // List active providers by default; including inactive providers requires admin access.
    @GetMapping
    public List<TrainingProviderResponse> getProviders(@RequestParam(defaultValue = "false") boolean includeInactive) {
        if (includeInactive) {
            return TrainingProviderResponse.fromList(service.getAllProviders());
        }
        return TrainingProviderResponse.fromList(service.getActiveProviders());
    }

    // 查看机构详情，由 Service 控制停用机构的可见性。
    // View provider details with inactive visibility controlled by the service.
    @GetMapping("/{providerId}")
    public TrainingProviderResponse getProvider(@PathVariable @Positive Long providerId) {
        return TrainingProviderResponse.from(service.getProviderById(providerId));
    }

    // 管理员新建培训机构。
    // Let an admin create a training provider.
    @PostMapping("")
    public ResponseEntity<TrainingProviderResponse> createProvider(@Valid @RequestBody TrainingProviderRequest request) {
        TrainingProviderResponse response = TrainingProviderResponse.from(service.createProvider(request.providerName(), request.contactEmail(), request.contactPhone(), request.website()));
        return ResponseEntity.created(URI.create("/api/training-providers/" + response.providerId())).body(response);
    }

    // 管理员修改机构联系资料。
    // Let an admin update provider contact details.
    @PutMapping("/{providerId}")
    public TrainingProviderResponse updateProvider(@PathVariable @Positive Long providerId, @Valid @RequestBody TrainingProviderRequest request) {
        return TrainingProviderResponse.from(service.updateProvider(providerId, request.providerName(), request.contactEmail(), request.contactPhone(), request.website()));
    }

    // 管理员启用机构。
    // Let an admin activate a provider.
    @PostMapping("/{providerId}/activate")
    public ResponseEntity<Void> activateProvider(@PathVariable @Positive Long providerId) {
        service.activateProvider(providerId);
        return ResponseEntity.noContent().build();
    }

    // 管理员停用机构并保留历史关联。
    // Let an admin deactivate a provider while retaining history.
    @PostMapping("/{providerId}/deactivate")
    public ResponseEntity<Void> deactivateProvider(@PathVariable @Positive Long providerId) {
        service.deactivateProvider(providerId);
        return ResponseEntity.noContent().build();
    }

}
