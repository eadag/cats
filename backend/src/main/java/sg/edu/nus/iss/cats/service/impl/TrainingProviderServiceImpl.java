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
public class TrainingProviderServiceImpl implements TrainingProviderService {
    private final TrainingProviderRepository providers;
    private final ServiceAccess access;

    // 通过构造器接收并保存所需的 Repository 或辅助组件，供培训机构查询与维护使用；依赖由 Spring 注入。
    // Receive and retain the repositories or helpers needed for training-provider queries and maintenance; Spring supplies these dependencies.
    public TrainingProviderServiceImpl(TrainingProviderRepository providers, ServiceAccess access) {
        this.providers = providers;
        this.access = access;
    }

    // 登录后查询已启用的培训机构。
    // Return active training providers after requiring authentication.
    @Override
    public List<TrainingProvider> getActiveProviders() { access.current(); return providers.findByIsActiveTrue(); }
    // 管理员查询全部培训机构，包括已停用的机构。
    // Let an admin list every training provider, including inactive ones.
    @Override
    public List<TrainingProvider> getAllProviders() { access.admin(); return providers.findAll(); }
    // 登录后查询培训机构详情；已停用机构仅允许管理员查看。
    // Return provider details after authentication; inactive providers are visible only to admins.
    @Override
    public TrainingProvider getProviderById(Long providerId) {
        Employee actor = access.current(); TrainingProvider item = find(providerId);
        if (!Boolean.TRUE.equals(item.getIsActive()) && !access.hasRole(actor, "ADMIN"))
            throw new SecurityException("Inactive provider is only available to admins");
        return item;
    }
    // 管理员创建培训机构，保存名称、联系邮箱、电话和网站，并由实体校验字段。
    // Let an admin create a provider with its name, contact email, phone and website, using entity field validation.
    @Override
    @Transactional
    public TrainingProvider createProvider(String name, String email, String phone, String website) {
        access.admin(); return providers.save(new TrainingProvider(name, email, phone, website));
    }
    // 管理员更新培训机构的名称和联系资料；任一字段校验失败时，事务回滚全部修改。
    // Let an admin update a provider's name and contact details; a failed field check rolls back all changes in the transaction.
    @Override
    @Transactional
    public TrainingProvider updateProvider(Long providerId, String name, String email, String phone, String website) {
        access.admin(); TrainingProvider item = find(providerId);
        item.setProviderName(name); item.setContactEmail(email); item.setContactPhone(phone); item.setWebsite(website);
        return providers.save(item);
    }
    // 管理员启用培训机构，允许其参与需要启用机构的课程操作。
    // Let an admin activate a provider for course operations that require an active provider.
    @Override
    @Transactional
    public void activateProvider(Long providerId) { access.admin(); find(providerId).activate(); }
    // 管理员停用培训机构，保留已有课程关联和历史记录。
    // Let an admin deactivate a provider while retaining existing course associations and history.
    @Override
    @Transactional
    public void deactivateProvider(Long providerId) { access.admin(); find(providerId).deactivate(); }
    // 校验 ID 并查询培训机构记录，不存在时抛出异常，供本类业务方法复用。
    // Validate the ID and load the training provider record or fail if missing, for reuse by this service.
    private TrainingProvider find(Long id) {
        ServiceChecks.id(id, "Provider ID");
        return ServiceChecks.found(providers.findById(id), "Training provider");
    }

}
