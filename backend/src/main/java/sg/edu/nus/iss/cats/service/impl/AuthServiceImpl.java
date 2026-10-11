package sg.edu.nus.iss.cats.service.impl;

import java.nio.charset.StandardCharsets;
import jakarta.persistence.EntityManager;
import jakarta.persistence.LockModeType;
import jakarta.persistence.PersistenceContext;
import java.util.Optional;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import sg.edu.nus.iss.cats.entity.Employee;
import sg.edu.nus.iss.cats.exception.AccountInactiveException;
import sg.edu.nus.iss.cats.enums.LoginMode;
import sg.edu.nus.iss.cats.service.support.ServiceAccess;
import sg.edu.nus.iss.cats.repository.EmployeeRepository;
import sg.edu.nus.iss.cats.service.AuthService;

// 验证凭证、入口资格并查询当前身份；HTTP 和 Session 的创建、销毁由 Web 层处理。
// Verify credentials and entrance eligibility and query identity; the web layer creates and invalidates HTTP sessions.
@Service
@Transactional(readOnly = true)
public class AuthServiceImpl implements AuthService {
    private final EmployeeRepository employeeRepository;
    private final PasswordEncoder passwordEncoder;
    private final ServiceAccess access;
    @PersistenceContext
    private EntityManager entityManager;

    // 注入员工查询、BCrypt 编码器和统一权限检查，复用现有密码及角色数据。
    // Inject employee lookup, the BCrypt encoder and shared access checks to reuse existing credentials and roles.
    public AuthServiceImpl(EmployeeRepository employeeRepository, PasswordEncoder passwordEncoder, ServiceAccess access) {
        this.employeeRepository = employeeRepository;
        this.passwordEncoder = passwordEncoder;
        this.access = access;
    }

    // 先检查输入，再按用户名查询并调用 matches；不存在账号和密码错误都返回相同的失败结果。
    // Validate input, look up the username and call matches; missing accounts and incorrect passwords share the same failure result.
    @Override
    public Optional<Long> verifyCredentials(String username, String password, LoginMode loginMode) {
        if (loginMode == null) throw new IllegalArgumentException("Login mode is required");
        if (username == null || username.isBlank() || username.length() > 255
                || password == null || password.isBlank()) {
            return Optional.empty();
        }

        // BCrypt 最多处理 72 个 UTF-8 字节；密码保持原样，不裁剪、不截断。
        // BCrypt accepts at most 72 UTF-8 bytes; keep the password unchanged without trimming or truncating it.
        if (password.getBytes(StandardCharsets.UTF_8).length > 72) {
            return Optional.empty();
        }

        Optional<Employee> employee = employeeRepository.findByUsername(username.strip());
        // 不存在账号仍返回统一凭证错误；停用状态在密码验证成功后单独判断。
        // Unknown accounts retain the generic credential error; check activation only after verifying the password.
        if (employee.isEmpty()) {
            return Optional.empty();
        }

        if (!passwordEncoder.matches(password, employee.get().getPasswordHash())) {
            return Optional.empty();
        }

        // 密码正确但账号停用时返回专门异常，不授予入口权限或创建 Session。
        // Reject inactive accounts with a dedicated exception after password verification, before entrance access or session creation.
        if (!employee.get().getIsActive()) {
            throw new AccountInactiveException();
        }

        // 密码验证成功后才检查入口资格；Manager 可使用 Staff 入口，无需额外拥有 Staff 角色。
        // Check entrance eligibility only after verifying the password; managers can use Staff without a separate Staff role.
        if (!access.isModeAllowed(employee.get(), loginMode)) {
            throw new SecurityException("This account cannot use the selected login entrance");
        }
        return Optional.of(employee.get().getEmployeeId());
    }
    // 返回当前员工；权限检查会重新读取数据库角色，已撤销的入口资格不能继续使用。
    // Return the current employee; access checks reload database roles so revoked entrance eligibility cannot be reused.
    @Override
    public Employee getCurrentEmployee() {
        return access.current();
    }

    // 先确认当前会话仍有效，再返回服务端记录的入口。
    // Confirm that the session remains valid before returning its server-side entrance.
    @Override
    public LoginMode getCurrentLoginMode() {
        access.current();
        return access.getCurrentLoginMode();
    }

    // 当前会话确定本人；加锁后刷新密码，避免并发修改仍使用缓存中的旧哈希。
    // Resolve the owner from the session and refresh under a write lock to avoid checking a stale cached hash during concurrent changes.
    @Override
    @Transactional
    public void changePassword(String currentPassword, String newPassword, String confirmPassword) {
        Employee employee = access.current();
        validatePasswordInput(currentPassword);
        validatePasswordInput(newPassword);
        validatePasswordInput(confirmPassword);
        entityManager.refresh(employee, LockModeType.PESSIMISTIC_WRITE);
        if (!employee.getIsActive()) throw new sg.edu.nus.iss.cats.exception.AuthenticationRequiredException();
        if (!passwordEncoder.matches(currentPassword, employee.getPasswordHash()))
            throw new IllegalArgumentException("Current password is incorrect.");
        if (!newPassword.equals(confirmPassword))
            throw new IllegalArgumentException("The new passwords do not match.");
        if (newPassword.equals(currentPassword))
            throw new IllegalArgumentException("Choose a new password different from your current password.");
        employee.setPasswordHash(passwordEncoder.encode(newPassword));
        employeeRepository.saveAndFlush(employee);
    }

    // 复用现有 BCrypt 输入上限，保留密码中的空格，不裁剪或截断。
    // Reuse the existing BCrypt input limit, preserving spaces without trimming or truncating passwords.
    private void validatePasswordInput(String password) {
        if (password == null || password.isBlank()) throw new IllegalArgumentException("All password fields are required.");
        if (password.getBytes(StandardCharsets.UTF_8).length > 72)
            throw new IllegalArgumentException("Passwords must not exceed 72 UTF-8 bytes.");
    }
}
