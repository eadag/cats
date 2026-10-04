package sg.edu.nus.iss.cats.service.impl;

import java.nio.charset.StandardCharsets;
import java.util.Optional;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import sg.edu.nus.iss.cats.entity.Employee;
import sg.edu.nus.iss.cats.repository.EmployeeRepository;
import sg.edu.nus.iss.cats.service.AuthService;

// 只负责读取员工和校验密码；HTTP 请求及登录会话由 Web 层处理。
// Read employee records and verify passwords; the web layer handles HTTP requests and login sessions.
@Service
@Transactional(readOnly = true)
public class AuthServiceImpl implements AuthService {
    private final EmployeeRepository employeeRepository;
    private final PasswordEncoder passwordEncoder;

    // 注入员工 Repository 和已有的 BCrypt 编码器，不另建密码存储方式。
    // Inject the employee repository and existing BCrypt encoder without adding another password format.
    public AuthServiceImpl(EmployeeRepository employeeRepository, PasswordEncoder passwordEncoder) {
        this.employeeRepository = employeeRepository;
        this.passwordEncoder = passwordEncoder;
    }

    // 先检查输入，再按用户名查询并调用 matches；不存在账号和密码错误都返回相同的失败结果。
    // Validate input, look up the username and call matches; missing accounts and incorrect passwords share the same failure result.
    @Override
    public Optional<Long> verifyCredentials(String username, String password) {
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
        if (employee.isEmpty()) {
            return Optional.empty();
        }

        if (!passwordEncoder.matches(password, employee.get().getPasswordHash())) {
            return Optional.empty();
        }

        // 只返回服务器查询到的 ID，后续权限仍从员工的实际角色和关联记录判断。
        // Return only the ID loaded by the server; subsequent permissions use actual employee roles and related records.
        return Optional.of(employee.get().getEmployeeId());
    }
}
