package sg.edu.nus.iss.cats.service;

import java.util.List;
import java.util.Set;
import java.math.BigDecimal;
import java.time.*;
import sg.edu.nus.iss.cats.entity.*;
import sg.edu.nus.iss.cats.service.model.*;

public interface TrainingProviderService {
    // 登录后查询已启用的培训机构。
    // Return active training providers after requiring authentication.
    List<TrainingProvider> getActiveProviders();
    // 管理员查询全部培训机构，包括已停用的机构。
    // Let an admin list every training provider, including inactive ones.
    List<TrainingProvider> getAllProviders();
    // 登录后查询培训机构详情；已停用机构仅允许管理员查看。
    // Return provider details after authentication; inactive providers are visible only to admins.
    TrainingProvider getProviderById(Long providerId);
    // 管理员创建培训机构，保存名称、联系邮箱、电话和网站，并由实体校验字段。
    // Let an admin create a provider with its name, contact email, phone and website, using entity field validation.
    TrainingProvider createProvider(String name, String email, String phone, String website);
    // 管理员更新培训机构的名称和联系资料；任一字段校验失败时，事务回滚全部修改。
    // Let an admin update a provider's name and contact details; a failed field check rolls back all changes in the transaction.
    TrainingProvider updateProvider(Long providerId, String name, String email, String phone, String website);
    // 管理员启用培训机构，允许其参与需要启用机构的课程操作。
    // Let an admin activate a provider for course operations that require an active provider.
    void activateProvider(Long providerId);
    // 管理员停用培训机构，保留已有课程关联和历史记录。
    // Let an admin deactivate a provider while retaining existing course associations and history.
    void deactivateProvider(Long providerId);
}
