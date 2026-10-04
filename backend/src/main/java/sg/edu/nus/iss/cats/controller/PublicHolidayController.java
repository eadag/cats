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
@RequestMapping("/api/public-holidays")
public class PublicHolidayController {
    private final PublicHolidayService service;

    // 通过构造器注入业务服务及所需的 Web 辅助组件。
    // Inject the business service and required web helpers through the constructor.
    public PublicHolidayController(PublicHolidayService service) {
        this.service = service;
    }

    // 同时提供 start 和 end 时查询区间假期；省略两者则查询管理员维护列表。
    // Query a period when both start and end are provided; omit both for the admin maintenance list.
    @GetMapping
    public List<PublicHolidayResponse> getHolidays(@RequestParam(required = false) LocalDate start, @RequestParam(required = false) LocalDate end) {
        if (start == null && end == null) {
            return PublicHolidayResponse.fromList(service.getAllHolidays());
        }
        if (start == null || end == null) {
            throw new IllegalArgumentException("Both start and end dates are required");
        }
        return PublicHolidayResponse.fromList(service.getHolidaysInPeriod(start, end));
    }

    // 管理员新增假期；历史课程日历保护由 Service 执行。
    // Let an admin add a holiday; the service protects historical course calendars.
    @PostMapping
    public ResponseEntity<PublicHolidayResponse> createHoliday(@Valid @RequestBody PublicHolidayRequest request) {
        PublicHolidayResponse response = PublicHolidayResponse.from(service.createHoliday(
            request.holidayName(), request.holidayStartDate(), request.holidayDuration()));
        return ResponseEntity.status(HttpStatus.CREATED).body(response);
    }

    // 管理员更新假期。
    // Let an admin update a holiday.
    @PutMapping("/{holidayId}")
    public PublicHolidayResponse updateHoliday(@PathVariable @Positive Long holidayId, @Valid @RequestBody PublicHolidayRequest request) {
        return PublicHolidayResponse.from(service.updateHoliday(holidayId, request.holidayName(), request.holidayStartDate(), request.holidayDuration()));
    }

    // 管理员删除假期，由 Service 检查是否影响历史额度。
    // Let an admin delete a holiday after the service checks historical allowance effects.
    @DeleteMapping("/{holidayId}")
    public ResponseEntity<Void> deleteHoliday(@PathVariable @Positive Long holidayId) {
        service.deleteHoliday(holidayId);
        return ResponseEntity.noContent().build();
    }

}
