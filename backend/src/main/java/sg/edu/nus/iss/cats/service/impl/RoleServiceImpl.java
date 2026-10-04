package sg.edu.nus.iss.cats.service.impl;

import java.util.*;
import java.math.BigDecimal;
import java.time.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import jakarta.persistence.EntityNotFoundException;
import sg.edu.nus.iss.cats.entity.*;
import sg.edu.nus.iss.cats.enums.*;
import sg.edu.nus.iss.cats.repository.*;
import sg.edu.nus.iss.cats.service.*;
import sg.edu.nus.iss.cats.service.support.*;

@Service
@Transactional(readOnly = true)
public class RoleServiceImpl implements RoleService {
    private final RoleRepository roles;
    private final ServiceAccess access;

    // 通过构造器接收并保存所需的 Repository 或辅助组件，供系统角色查询使用；依赖由 Spring 注入。
    // Receive and retain the repositories or helpers needed for system-role queries; Spring supplies these dependencies.
    public RoleServiceImpl(RoleRepository roles, ServiceAccess access) {
        this.roles = roles;
        this.access = access;
    }

    // 管理员查询已存在的系统角色，供员工角色分配时选择。
    // Let an admin list existing system roles for employee role assignment.
    @Override
    public List<Role> getAllRoles() { access.admin(); return roles.findAll(); }
    // 管理员按角色 ID 查询角色；检查 ID 非空，记录不存在时抛出异常。
    // Let an admin find a role by its nonblank ID, failing if no record exists.
    @Override
    public Role getRoleById(String roleId) {
        access.admin();
        return ServiceChecks.found(roles.findById(ServiceChecks.text(roleId, "Role ID", 255)), "Role");
    }

}
