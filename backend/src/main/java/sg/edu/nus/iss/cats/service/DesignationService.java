package sg.edu.nus.iss.cats.service;

import java.util.List;
import java.util.Set;
import java.math.BigDecimal;
import java.time.*;
import sg.edu.nus.iss.cats.entity.*;
import sg.edu.nus.iss.cats.service.model.*;

public interface DesignationService {
    // 管理员查询所有职位分类及其标准培训额度。
    // Let an admin list all designations and their standard training entitlements.
    List<Designation> getAllDesignations();
    // 管理员按 ID 查询一个职位分类；不存在时抛出异常。
    // Let an admin find a designation by ID, failing when it does not exist.
    Designation getDesignationById(Long designationId);
    // 管理员创建职位分类，检查名称未重复，并由实体校验培训资金和天数。
    // Let an admin create a designation after checking its name is unique and using entity validation for money and days.
    Designation createDesignation(String name, BigDecimal budget, BigDecimal days);

    // 管理员修改分类名称、标准资金和天数；检查重名及金额范围，不追溯重置员工已有余额。
    // Let an admin update the name and standard money and days; validate uniqueness and amount ranges without resetting existing employee balances.
    Designation updateDesignation(Long designationId, String name, BigDecimal budget, BigDecimal days);
}
