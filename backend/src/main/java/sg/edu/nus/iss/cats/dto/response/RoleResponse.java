package sg.edu.nus.iss.cats.dto.response;

import sg.edu.nus.iss.cats.entity.Role;
import java.util.ArrayList;
import java.util.List;

// 返回公开字段，不直接序列化 JPA 实体或关联对象图。
// Expose selected fields without serializing JPA entities or their object graphs.
public record RoleResponse(
    String roleId, 
    String roleName
) {
    // 将实体的公开字段转换为响应，不访问关联对象的非 ID 属性。
    // Map public entity fields to a response without reading non-ID properties of associated objects.
    public static RoleResponse from(Role item) {
        return new RoleResponse(item.getRoleId(), item.getRoleName());
    }

    // 用普通循环转换列表，不使用 lambda，也不返回实体集合。
    // Convert the list with a regular loop, without lambdas or entity collections in the response.
    public static List<RoleResponse> fromList(List<Role> items) {
        List<RoleResponse> responses = new ArrayList<>();
        for (Role item : items) {
            responses.add(from(item));
        }
        return responses;
    }
}
