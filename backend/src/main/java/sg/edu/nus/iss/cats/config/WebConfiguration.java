package sg.edu.nus.iss.cats.config;

import jakarta.servlet.MultipartConfigElement;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnMissingBean;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;

// 提供 Web 接口需要的密码编码和上传限制；基础登录的会话由 AuthController 管理。
// Supply password encoding and upload limits; AuthController manages basic login sessions.
@Configuration
public class WebConfiguration {
    // 只注册 BCrypt 编码器，不启用 Spring Security 的默认登录页面或过滤器。
    // Register a BCrypt encoder without enabling a default security login page or filter chain.
    @Bean
    @ConditionalOnMissingBean(PasswordEncoder.class)
    public PasswordEncoder passwordEncoder() {
        return new BCryptPasswordEncoder();
    }

    // 单文件上限与存储层一致；请求上限允许两份必需证明和少量 JSON 元数据。
    // Align the file limit with storage; allow two required files and a small JSON overhead per request.
    @Bean
    @ConditionalOnMissingBean(MultipartConfigElement.class)
    public MultipartConfigElement multipartConfigElement(
            @Value("${cats.storage.max-file-bytes:10485760}") long maxFileBytes) {
        if (maxFileBytes <= 0) {
            throw new IllegalArgumentException("File size limit must be positive");
        }
        long maxRequestBytes = Math.addExact(Math.multiplyExact(maxFileBytes, 2), 1048576);
        return new MultipartConfigElement("", maxFileBytes, maxRequestBytes, 0);
    }
}
