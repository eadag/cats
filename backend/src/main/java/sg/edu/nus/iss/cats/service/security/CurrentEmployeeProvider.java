package sg.edu.nus.iss.cats.service.security;

public interface CurrentEmployeeProvider {
    // 定义取得当前登录员工 ID 的契约；实现必须从已验证的会话或身份信息读取，不能信任前端自报身份。
    // Define how to obtain the current employee ID from a verified session or principal, never from an untrusted client identity claim.
    Long getCurrentEmployeeId();
}
