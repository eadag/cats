package sg.edu.nus.iss.cats.service;

import static org.junit.jupiter.api.Assertions.*;
import java.math.BigDecimal;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.function.Executable;
import org.springframework.test.util.ReflectionTestUtils;
import sg.edu.nus.iss.cats.entity.*;
import sg.edu.nus.iss.cats.service.support.ServiceAccess;
import sg.edu.nus.iss.cats.enums.LoginMode;
import sg.edu.nus.iss.cats.service.security.CurrentEmployeeProvider;
import sg.edu.nus.iss.cats.service.security.SessionCurrentEmployeeProvider;

class ServiceAccessTests {
    // 没有 HTTP 会话上下文时，当前员工提供器拒绝访问。
    // Reject access when no HTTP session context is available.
    @Test
    void missingSessionAuthenticationRejectsAccess() {
        assertThrows(SecurityException.class, new Executable() {
            @Override public void execute() {
                new SessionCurrentEmployeeProvider().getCurrentEmployeeId();
            }
        });
    }

    @Test
    void directManagerMustHaveRoleAndCannotBeOwner() {
        ServiceAccess access = new ServiceAccess(null, new CurrentEmployeeProvider() {
            // 固定当前测试调用者为经理本人。
            // Fix the test caller to the manager's own identity.
            @Override public Long getCurrentEmployeeId() { return 1L; }

            // 经理与普通员工使用同一个 Staff 入口。
            // Managers and ordinary staff use the same Staff entrance.
            @Override public LoginMode getCurrentLoginMode() { return LoginMode.STAFF; }
        });
        Employee manager = employee(1L); Employee owner = employee(2L);
        owner.setReportingManager(manager);
        assertFalse(access.directManager(manager, owner));
        manager.addRole(new Role("manager", "Manager"));
        assertTrue(access.directManager(manager, owner));
        assertFalse(access.directManager(manager, manager));
        assertFalse(access.directManager(employee(3L), owner));
    }

    private Employee employee(Long id) {
        Designation designation = new Designation("Test", BigDecimal.TEN, BigDecimal.TEN);
        Employee employee = new Employee("test" + id, "encoded-test-value", "Test", "test@example.com", "Tester", null, designation);
        ReflectionTestUtils.setField(employee, "employeeId", id);
        return employee;
    }
}
