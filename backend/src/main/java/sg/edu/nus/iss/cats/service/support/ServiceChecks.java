package sg.edu.nus.iss.cats.service.support;

import java.math.BigDecimal;
import java.util.Optional;
import jakarta.persistence.EntityNotFoundException;

public final class ServiceChecks {
    // 私有构造器阻止创建工具类实例；本类方法均通过类名静态调用。
    // Prevent instantiation of this utility class; its methods are called statically on the class.
    private ServiceChecks() {}

    // 检查数据库 ID 非空且大于零；name 用于生成清楚的字段错误提示。
    // Require a nonnull positive database ID, using name in the validation error message.
    public static void id(Long id, String name) {
        if (id == null || id <= 0) throw new IllegalArgumentException(name + " must be positive");
    }

    // 检查字符串非空且不超过指定长度，再去除首尾空白并返回；校验失败时抛出参数异常。
    // Require nonblank text within the supplied length limit, then return it with surrounding whitespace stripped; fail for invalid input.
    public static String text(String value, String name, int length) {
        if (value == null || value.isBlank() || value.length() > length)
            throw new IllegalArgumentException(name + " is required and must not exceed " + length + " characters");
        return value.strip();
    }

    // 从 Optional 中取出查询结果；没有记录时抛出包含对象名称的 EntityNotFoundException，不使用 lambda。
    // Unwrap an Optional query result or throw EntityNotFoundException with the object name, without a lambda.
    public static <T> T found(Optional<T> value, String name) {
        if (value.isEmpty()) throw new EntityNotFoundException(name + " not found");
        return value.get();
    }

    // 检查数值非空、非负且可存入 DECIMAL(10,2)：最大 99999999.99，有效小数位最多两位。
    // Require a nonnull nonnegative value fitting DECIMAL(10,2), at most 99999999.99 with no more than two significant fractional digits.
    public static void nonNegative(BigDecimal value, String name) {
        if (value == null || value.signum() < 0 || value.compareTo(new BigDecimal("99999999.99")) > 0
                || value.stripTrailingZeros().scale() > 2)
            throw new IllegalArgumentException(name + " must fit a non-negative DECIMAL(10,2)");
    }
}
