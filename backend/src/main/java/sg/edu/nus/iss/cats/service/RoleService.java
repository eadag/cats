package sg.edu.nus.iss.cats.service;

import java.util.List;
import java.util.Set;
import java.math.BigDecimal;
import java.time.*;
import sg.edu.nus.iss.cats.entity.*;
import sg.edu.nus.iss.cats.service.model.*;

public interface RoleService {

    // 管理员查询已存在的系统角色，供员工角色分配时选择。
    // Let an admin list existing system roles for employee role assignment.
    List<Role> getAllRoles();
    // 管理员按角色 ID 查询角色；检查 ID 非空，记录不存在时抛出异常。
    // Let an admin find a role by its nonblank ID, failing if no record exists.
    Role getRoleById(String roleId);
}
