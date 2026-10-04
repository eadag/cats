package sg.edu.nus.iss.cats.dto.response;

import sg.edu.nus.iss.cats.entity.PublicHoliday;
import java.util.ArrayList;
import java.util.List;
import java.time.*;

// 返回公开字段，不直接序列化 JPA 实体或关联对象图。
// Expose selected fields without serializing JPA entities or their object graphs.
public record PublicHolidayResponse(
    Long holidayId, 
    String holidayName, 
    LocalDate holidayStartDate, 
    Integer holidayDuration
) {
    // 将实体的公开字段转换为响应，不访问关联对象的非 ID 属性。
    // Map public entity fields to a response without reading non-ID properties of associated objects.
    public static PublicHolidayResponse from(PublicHoliday item) {
        return new PublicHolidayResponse(item.getHolidayId(), item.getHolidayName(), item.getHolidayStartDate(), item.getHolidayDuration());
    }

    // 用普通循环转换列表，不使用 lambda，也不返回实体集合。
    // Convert the list with a regular loop, without lambdas or entity collections in the response.
    public static List<PublicHolidayResponse> fromList(List<PublicHoliday> items) {
        List<PublicHolidayResponse> responses = new ArrayList<>();
        for (PublicHoliday item : items) {
            responses.add(from(item));
        }
        return responses;
    }
}
