package sg.edu.nus.iss.cats.service.security;

import org.springframework.boot.autoconfigure.condition.ConditionalOnMissingBean;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration
public class UnconfiguredCurrentEmployeeProvider {

    // 仅在没有正式身份提供器时注册默认实现；默认实现始终拒绝受保护调用，等待认证模块接入。
    // Register a fallback only when no real identity provider exists; it always rejects protected access until authentication is connected.
    @Bean
    @ConditionalOnMissingBean(CurrentEmployeeProvider.class)
    public CurrentEmployeeProvider currentEmployeeProvider() {
        return new CurrentEmployeeProvider() {
            // 默认匿名实现不提供任何员工 ID，而是抛出认证未配置异常，避免系统误把调用方当作已登录用户。
            // The fallback anonymous implementation returns no employee ID and throws an authentication-not-configured exception instead of treating the caller as signed in.
            @Override
            public Long getCurrentEmployeeId() {
                throw new SecurityException("Authentication has not been configured");
            }
        };
    }
}
