package sg.edu.nus.iss.cats.support;

import java.util.Locale;

// 业务编号仅用于展示，数据库主键和请求参数继续使用原数字 ID。
// Business numbers are display values; database keys and request parameters retain numeric IDs.
public final class BusinessNumber {
    private BusinessNumber() {}

    // 生成课程编号；六位是最小长度，超过六位不会截断。
    // Format a course number with a minimum of six digits, without truncating larger IDs.
    public static String course(Long id) { return format("CRS", id); }

    // 生成申请编号，不分配新序列或修改数据库。
    // Format an application number without allocating a new sequence or modifying the database.
    public static String application(Long id) { return format("APP", id); }

    // 生成报销编号，撤回后重新提交的新记录使用自己的主键。
    // Format a claim number; a new claim after withdrawal uses its own primary key.
    public static String claim(Long id) { return format("CLM", id); }

    // 生成员工编号，不改变登录账号或人员关联。
    // Format an employee number without changing the login account or employee associations.
    public static String employee(Long id) { return format("EMP", id); }

    // 固定区域保证编号始终使用 ASCII 数字；未保存的对象没有业务编号。
    // Fix the locale for ASCII digits; unsaved objects do not have a business number.
    private static String format(String prefix, Long id) {
        if (id == null) return null;
        if (id <= 0) throw new IllegalArgumentException("ID must be positive");
        return String.format(Locale.ROOT, "%s-%06d", prefix, id);
    }
}
