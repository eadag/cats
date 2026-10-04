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
public class DesignationServiceImpl implements DesignationService {
    private final DesignationRepository designations;
    private final ServiceAccess access;

    // 通过构造器接收并保存所需的 Repository 或辅助组件，供职位分类及标准培训额度维护使用；依赖由 Spring 注入。
    // Receive and retain the repositories or helpers needed for designation and entitlement maintenance; Spring supplies these dependencies.
    public DesignationServiceImpl(DesignationRepository designations, ServiceAccess access) {
        this.designations = designations;
        this.access = access;
    }

    // 管理员查询所有职位分类及其标准培训额度。
    // Let an admin list all designations and their standard training entitlements.
    @Override
    public List<Designation> getAllDesignations() { access.admin(); return designations.findAll(); }
    // 管理员按 ID 查询一个职位分类；不存在时抛出异常。
    // Let an admin find a designation by ID, failing when it does not exist.
    @Override
    public Designation getDesignationById(Long designationId) { access.admin(); return find(designationId); }
    // 管理员创建职位分类，检查名称未重复，并由实体校验培训资金和天数。
    // Let an admin create a designation after checking its name is unique and using entity validation for money and days.
    @Override
    @Transactional
    public Designation createDesignation(String name, BigDecimal budget, BigDecimal days) {
        access.admin(); name = ServiceChecks.text(name, "Designation name", 255);
        if (designations.existsByDesignationName(name)) throw new IllegalArgumentException("Designation name already exists");
        return designations.save(new Designation(name, budget, days));
    }
    // 管理员修改分类名称、标准资金和天数；检查重名及金额范围，不追溯重置员工已有余额。
    // Let an admin update the name and standard money and days; validate uniqueness and amount ranges without resetting existing employee balances.
    @Override
    @Transactional
    public Designation updateDesignation(Long designationId, String name, BigDecimal budget, BigDecimal days) {
        access.admin(); Designation item = find(designationId);
        name = ServiceChecks.text(name, "Designation name", 255);
        Optional<Designation> existing = designations.findByDesignationName(name);
        if (existing.isPresent() && !existing.get().getDesignationId().equals(designationId))
            throw new IllegalArgumentException("Designation name already exists");
        ServiceChecks.nonNegative(budget, "Budget"); ServiceChecks.nonNegative(days, "Days");
        item.setDesignationName(name); item.setAnnualEntitledBudget(budget); item.setAnnualEntitledDays(days);
        return designations.save(item);
    }
    // 校验 ID 并查询职位分类记录，不存在时抛出异常，供本类业务方法复用。
    // Validate the ID and load the designation record or fail if missing, for reuse by this service.
    private Designation find(Long id) {
        ServiceChecks.id(id, "Designation ID");
        return ServiceChecks.found(designations.findById(id), "Designation");
    }

}
