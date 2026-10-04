package sg.edu.nus.iss.cats.service;

import java.util.Optional;

public interface AuthService {
    // 验证账号密码；成功返回数据库中的员工 ID，失败返回 Optional.empty()，不创建 Session。
    // Verify credentials; return the database employee ID on success or Optional.empty() on failure, without creating a session.
    Optional<Long> verifyCredentials(String username, String password);
}
