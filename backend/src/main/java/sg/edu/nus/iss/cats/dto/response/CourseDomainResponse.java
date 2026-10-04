package sg.edu.nus.iss.cats.dto.response;

import sg.edu.nus.iss.cats.entity.CourseDomain;
import java.util.ArrayList;
import java.util.List;
import sg.edu.nus.iss.cats.enums.CourseDomainName;

// 返回公开字段，不直接序列化 JPA 实体或关联对象图。
// Expose selected fields without serializing JPA entities or their object graphs.
public record CourseDomainResponse(
    Long domainId, 
    String domainCode, 
    CourseDomainName domainName, 
    Boolean active
) {
    // 将实体的公开字段转换为响应，不访问关联对象的非 ID 属性。
    // Map public entity fields to a response without reading non-ID properties of associated objects.
    public static CourseDomainResponse from(CourseDomain item) {
        return new CourseDomainResponse(item.getDomainId(), item.getDomainCode(), item.getDomainName(), item.getIsActive());
    }

    // 用普通循环转换列表，不使用 lambda，也不返回实体集合。
    // Convert the list with a regular loop, without lambdas or entity collections in the response.
    public static List<CourseDomainResponse> fromList(List<CourseDomain> items) {
        List<CourseDomainResponse> responses = new ArrayList<>();
        for (CourseDomain item : items) {
            responses.add(from(item));
        }
        return responses;
    }
}
