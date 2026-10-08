package sg.edu.nus.iss.cats.entity;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalTime;

import sg.edu.nus.iss.cats.enums.CourseBatchStatus;
import sg.edu.nus.iss.cats.enums.CourseCategoryName;
import sg.edu.nus.iss.cats.enums.CourseDomainName;

/** 测试数据工厂，只创建内存对象，不访问真实账号或数据库。 */
final class DomainFixtures {
    private DomainFixtures() {
    }

    static Designation designation() {
        return new Designation("Test designation", new BigDecimal("1000"), new BigDecimal("10"));
    }

    static Employee employee() {
        return new Employee("staff", "test-password-hash", "Test Employee", "staff@example.com",
                "Developer", null, designation());
    }

    static EmployeeTrainingBalance balance(String amount, String days) {
        Employee employee = employee();
        return new EmployeeTrainingBalance(employee, new BigDecimal(amount), new BigDecimal(days),
                employee.getDesignation());
    }

    static TrainingProvider provider() {
        return new TrainingProvider("Test provider", "contact@example.com", "12345678", "https://example.com");
    }

    static Course course() {
        return new Course("Test course", new CourseCategory(CourseCategoryName.INTERNAL, "INTERNAL"),
                new CourseDomain("TECH", CourseDomainName.TECHNOLOGY, true), provider());
    }

    static CourseBatch batch() {
        return new CourseBatch(course(), CourseBatchStatus.OPEN, LocalDate.of(2030, 1, 2),
                new BigDecimal("1.5"), new BigDecimal("100"), LocalTime.of(9, 0), 20);
    }

    static CourseApplication application() {
        return new CourseApplication("Improve job skills", null, balance("1000", "10"), batch());
    }
}
