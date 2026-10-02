package sg.edu.nus.iss.cats.entity;

import static org.junit.jupiter.api.Assertions.*;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.stream.Stream;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.MethodSource;
import org.springframework.test.util.ReflectionTestUtils;

import sg.edu.nus.iss.cats.enums.AttachmentType;
import sg.edu.nus.iss.cats.enums.CourseCategoryName;
import sg.edu.nus.iss.cats.enums.CourseDomainName;

class DomainValidationTests {
    static Stream<String> invalidText() {
        return Stream.of(null, "", " \t\n", "x".repeat(256));
    }

    @ParameterizedTest
    @MethodSource("invalidText")
    void constructorsRejectMissingOrOversizedRequiredText(String value) {
        assertThrows(IllegalArgumentException.class, () -> new Employee(value, "hash", "Name",
                "a@example.com", "Developer", null, DomainFixtures.level()));
        assertThrows(IllegalArgumentException.class, () -> new SuperiorLevel(value, BigDecimal.ZERO, BigDecimal.ZERO));
        assertThrows(IllegalArgumentException.class, () -> new Role("role-1", value, "Staff"));
        assertThrows(IllegalArgumentException.class, () -> new TrainingProvider("Provider", "a@example.com", "1234", value));
        assertThrows(IllegalArgumentException.class, () -> new PublicHoliday(value, LocalDate.of(2020, 1, 1), 1));
        assertThrows(IllegalArgumentException.class, () -> new CourseCategory(CourseCategoryName.INTERNAL, value));
        assertThrows(IllegalArgumentException.class, () -> new CourseDomain(value, CourseDomainName.TECHNOLOGY, true));
    }

    @ParameterizedTest
    @MethodSource("invalidText")
    void failedSettersLeaveExistingValuesUnchanged(String value) {
        CourseCategory category = new CourseCategory(CourseCategoryName.INTERNAL, "INTERNAL");
        assertThrows(IllegalArgumentException.class, () -> category.setCategoryCode(value));
        assertEquals("INTERNAL", category.getCategoryCode());

        CourseDomain domain = new CourseDomain("TECH", CourseDomainName.TECHNOLOGY, true);
        assertThrows(IllegalArgumentException.class, () -> domain.setDomainCode(value));
        assertEquals("TECH", domain.getDomainCode());

        Employee employee = DomainFixtures.employee();
        assertThrows(IllegalArgumentException.class, () -> employee.setUsername(value));
        assertThrows(IllegalArgumentException.class, () -> employee.setPasswordHash(value));
        assertThrows(IllegalArgumentException.class, () -> employee.setFullName(value));
        assertThrows(IllegalArgumentException.class, () -> employee.setEmail(value));
        assertThrows(IllegalArgumentException.class, () -> employee.setDesignationName(value));
        assertAll(() -> assertEquals("staff", employee.getUsername()),
                () -> assertEquals("test-password-hash", employee.getPasswordHash()),
                () -> assertEquals("Test Employee", employee.getFullName()),
                () -> assertEquals("staff@example.com", employee.getEmail()),
                () -> assertEquals("Developer", employee.getDesignationName()));

        TrainingProvider provider = DomainFixtures.provider();
        assertThrows(IllegalArgumentException.class, () -> provider.setProviderName(value));
        assertThrows(IllegalArgumentException.class, () -> provider.setContactEmail(value));
        assertThrows(IllegalArgumentException.class, () -> provider.setContactPhone(value));
        assertThrows(IllegalArgumentException.class, () -> provider.setWebsite(value));
        assertAll(() -> assertEquals("Test provider", provider.getProviderName()),
                () -> assertEquals("contact@example.com", provider.getContactEmail()),
                () -> assertEquals("12345678", provider.getContactPhone()),
                () -> assertEquals("https://example.com", provider.getWebsite()));

        Role role = new Role("role-1", "STAFF", "Staff");
        assertThrows(IllegalArgumentException.class, () -> role.setRoleCode(value));
        assertThrows(IllegalArgumentException.class, () -> role.setRoleName(value));
        assertEquals("STAFF", role.getRoleCode());
        assertEquals("Staff", role.getRoleName());
    }

    @Test
    void supportsNoManagerButRejectsSelfManagementByReferenceOrId() {
        Employee employee = DomainFixtures.employee();
        Employee manager = DomainFixtures.employee();
        employee.setReportingManager(manager);
        assertThrows(IllegalArgumentException.class, () -> employee.setReportingManager(employee));
        assertSame(manager, employee.getReportingManager());
        // 模拟从不同持久化上下文取得的同一员工；生产代码没有主键 setter。
        Employee sameIdentity = DomainFixtures.employee();
        ReflectionTestUtils.setField(employee, "employeeId", 17L);
        ReflectionTestUtils.setField(sameIdentity, "employeeId", 17L);
        assertThrows(IllegalArgumentException.class, () -> employee.setReportingManager(sameIdentity));
        assertSame(manager, employee.getReportingManager());
        employee.setReportingManager(null);
        assertNull(employee.getReportingManager());
        assertThrows(IllegalArgumentException.class, () -> employee.setSuperiorLevel(null));
        assertNotNull(employee.getSuperiorLevel());
    }

    @Test
    void rolesUsePersistentIdentityAndCollectionCannotBeMutatedExternally() {
        Employee employee = DomainFixtures.employee();
        Role first = new Role("staff-role", "STAFF", "Staff");
        Role anotherInstance = new Role("staff-role", "STAFF", "Staff");
        employee.addRole(first);
        employee.addRole(anotherInstance);
        assertEquals(1, employee.getRoles().size());
        assertThrows(UnsupportedOperationException.class, () -> employee.getRoles().clear());
        assertThrows(IllegalArgumentException.class, () -> employee.addRole(null));
        assertThrows(IllegalArgumentException.class, () -> employee.addRole(new Role()));
        employee.removeRole(anotherInstance);
        assertTrue(employee.getRoles().isEmpty());
        employee.removeRole(first);
        assertTrue(employee.getRoles().isEmpty());
    }

    @Test
    void enumNamesAndRequiredReferencesRemainMandatoryAfterCreation() {
        CourseCategory category = new CourseCategory(CourseCategoryName.INTERNAL, "INTERNAL");
        CourseDomain domain = new CourseDomain("TECH", CourseDomainName.TECHNOLOGY, true);
        assertThrows(IllegalArgumentException.class, () -> category.setCategoryName(null));
        assertThrows(IllegalArgumentException.class, () -> domain.setDomainName(null));
        assertEquals(CourseCategoryName.INTERNAL, category.getCategoryName());
        assertEquals(CourseDomainName.TECHNOLOGY, domain.getDomainName());
        assertThrows(IllegalArgumentException.class, () -> new CourseDomain("TECH", CourseDomainName.TECHNOLOGY, null));
        assertThrows(IllegalArgumentException.class, () -> new Employee("e", "hash", "Name", "a@example.com", "Title", null, null));
    }

    @Test
    void historicalHolidaysAreValidButInvalidChangesPreserveTheRecord() {
        LocalDate historicalDate = LocalDate.of(2020, 1, 1);
        PublicHoliday holiday = new PublicHoliday("Holiday", historicalDate, 2);
        for (Integer duration : new Integer[] {null, 0, -1}) {
            assertThrows(IllegalArgumentException.class, () -> holiday.setHolidayDuration(duration));
            assertThrows(IllegalArgumentException.class, () -> new PublicHoliday("Holiday", historicalDate, duration));
        }
        assertThrows(IllegalArgumentException.class, () -> holiday.setHolidayStartDate(null));
        assertThrows(IllegalArgumentException.class, () -> holiday.setHolidayName(" "));
        assertEquals(historicalDate, holiday.getHolidayStartDate());
        assertEquals(2, holiday.getHolidayDuration());
        assertEquals("Holiday", holiday.getHolidayName());
    }

    @Test
    void attachmentMetadataHonorsItsOwnColumnLengthsAndRequiredReferences() {
        CourseFeeClaim claim = new CourseFeeClaim(new BigDecimal("50"), DomainFixtures.application());
        ClaimAttachment attachment = new ClaimAttachment(AttachmentType.RECEIPT, "x".repeat(255),
                "k".repeat(255), "m".repeat(100), claim);
        assertNotNull(attachment.getUploadedAt());
        assertSame(claim, attachment.getCourseFeeClaim());
        assertThrows(IllegalArgumentException.class, () -> new ClaimAttachment(null, "a.pdf", "key", "application/pdf", claim));
        assertThrows(IllegalArgumentException.class, () -> new ClaimAttachment(AttachmentType.RECEIPT, "a.pdf", "key", "application/pdf", null));
        assertThrows(IllegalArgumentException.class, () -> new ClaimAttachment(AttachmentType.RECEIPT, "x".repeat(256), "key", "application/pdf", claim));
        assertThrows(IllegalArgumentException.class, () -> new ClaimAttachment(AttachmentType.RECEIPT, "a.pdf", " ", "application/pdf", claim));
        assertThrows(IllegalArgumentException.class, () -> new ClaimAttachment(AttachmentType.RECEIPT, "a.pdf", "key", "m".repeat(101), claim));
    }
}
