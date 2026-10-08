package sg.edu.nus.iss.cats.entity;

import static org.junit.jupiter.api.Assertions.*;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.util.Locale;

import javax.sql.DataSource;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.annotation.Transactional;

import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import jakarta.persistence.PersistenceException;
import sg.edu.nus.iss.cats.enums.AttachmentType;
import sg.edu.nus.iss.cats.enums.ClaimStatus;
import sg.edu.nus.iss.cats.enums.CourseBatchStatus;
import sg.edu.nus.iss.cats.enums.CourseCategoryName;
import sg.edu.nus.iss.cats.enums.CourseDomainName;

/** 验证真实 Hibernate 映射与写入读回；只使用 test profile 的独立 H2 数据库。 */
@SpringBootTest
@ActiveProfiles("test")
@Transactional
class DomainPersistenceTests {
    @PersistenceContext
    private EntityManager entityManager;

    @Autowired
    private DataSource dataSource;

    @Test
    void completeGraphRoundTripsWithSharedPrimaryKeyEnumsAndAuditFields() throws Exception {
        try (var connection = dataSource.getConnection()) {
            assertTrue(connection.getMetaData().getURL().startsWith("jdbc:h2:"));
            boolean referencesBalance = false;
            // 同名 employee_id 在申请表中应指向余额表，而不是误接 employee 表。
            try (var foreignKeys = connection.getMetaData().getImportedKeys(null, null, "course_application")) {
                while (foreignKeys.next()) {
                    if ("employee_id".equals(foreignKeys.getString("FKCOLUMN_NAME").toLowerCase(Locale.ROOT))) {
                        referencesBalance = "employee_training_balance".equals(
                                foreignKeys.getString("PKTABLE_NAME").toLowerCase(Locale.ROOT));
                    }
                }
            }
            assertTrue(referencesBalance);
        }

        CourseApplication application = persistApplication();
        // 员工当前分类改变后，余额仍保留分配额度时依据的分类。
        Long budgetDesignationId = application.getTrainingBalance().getBudgetDesignation().getDesignationId();
        Designation currentDesignation = new Designation("Current designation", new BigDecimal("2000"), new BigDecimal("15"));
        entityManager.persist(currentDesignation);
        application.getTrainingBalance().getEmployee().setDesignation(currentDesignation);
        Employee reviewer = application.getTrainingBalance().getEmployee().getReportingManager();
        application.approve(reviewer, "Approved");
        application.complete("Training completed");
        CourseFeeClaim claim = new CourseFeeClaim(new BigDecimal("50.1000"), application);
        claim.approve(reviewer, "Evidence checked");
        claim.markReimbursed(LocalDateTime.now());
        entityManager.persist(claim);
        ClaimAttachment receipt = new ClaimAttachment(AttachmentType.RECEIPT, "receipt.pdf", "claims/receipt-1", "application/pdf", claim);
        entityManager.persist(receipt);
        entityManager.persist(new ClaimAttachment(AttachmentType.COMPLETION_CERTIFICATE, "certificate.pdf", "claims/certificate-1", "application/pdf", claim));
        PublicHoliday holiday = new PublicHoliday("Historical holiday", LocalDate.of(2020, 1, 1), 1);
        entityManager.persist(holiday);
        entityManager.flush();

        Long employeeId = application.getTrainingBalance().getEmployee().getEmployeeId();
        Long applicationId = application.getApplicationId();
        Long categoryId = application.getCourseBatch().getCourse().getCourseCategory().getCategoryId();
        Long domainId = application.getCourseBatch().getCourse().getCourseDomain().getDomainId();
        Integer oldVersion = application.getVersion();
        assertEquals(employeeId, application.getTrainingBalance().getEmployeeId());
        assertNotNull(application.getSubmittedAt());
        assertNotNull(claim.getSubmittedAt());
        entityManager.clear();

        Employee loadedEmployee = entityManager.find(Employee.class, employeeId);
        assertEquals(1, loadedEmployee.getRoles().size());
        assertNotNull(loadedEmployee.getReportingManager());
        EmployeeTrainingBalance loadedBalance = entityManager.find(EmployeeTrainingBalance.class, employeeId);
        assertEquals(employeeId, loadedBalance.getEmployee().getEmployeeId());
        assertEquals(new BigDecimal("1000.00"), loadedBalance.getRemainingBalance());
        assertEquals("Developer", loadedEmployee.getJobTitle());
        assertEquals(currentDesignation.getDesignationId(), loadedEmployee.getDesignation().getDesignationId());
        assertEquals(budgetDesignationId, loadedBalance.getBudgetDesignation().getDesignationId());
        assertNotEquals(loadedEmployee.getDesignation().getDesignationId(), loadedBalance.getBudgetDesignation().getDesignationId());
        assertEquals("Developer", entityManager.createNativeQuery("select job_title from employee where employee_id = :id", String.class)
                .setParameter("id", employeeId).getSingleResult());
        assertEquals(CourseCategoryName.INTERNAL, entityManager.find(CourseCategory.class, categoryId).getCategoryName());
        assertEquals(CourseDomainName.TECHNOLOGY, entityManager.find(CourseDomain.class, domainId).getDomainName());
        assertEquals("INTERNAL", entityManager.createNativeQuery("select category_name from course_category where category_id = :id", String.class)
                .setParameter("id", categoryId).getSingleResult());
        assertEquals("TECHNOLOGY", entityManager.createNativeQuery("select domain_name from course_domain where domain_id = :id", String.class)
                .setParameter("id", domainId).getSingleResult());
        CourseFeeClaim loadedClaim = entityManager.find(CourseFeeClaim.class, claim.getClaimId());
        assertEquals(ClaimStatus.REIMBURSED, loadedClaim.getStatus());
        assertEquals(new BigDecimal("50.10"), loadedClaim.getClaimAmount());
        assertNotNull(loadedClaim.getReviewedAt());
        assertNotNull(loadedClaim.getReimbursedAt());
        assertEquals(claim.getClaimId(), entityManager.find(ClaimAttachment.class, receipt.getAttachmentId()).getCourseFeeClaim().getClaimId());
        assertEquals(oldVersion, entityManager.find(CourseApplication.class, applicationId).getVersion());
    }

    @Test
    void applicationVersionAndUpdateTimestampAreMaintainedByJpa() {
        CourseApplication application = persistApplication();
        entityManager.flush();
        Integer previousVersion = application.getVersion();
        LocalDateTime submittedAt = application.getSubmittedAt();
        application.updateDetails("More specific justification", null);
        entityManager.flush();
        assertEquals(previousVersion + 1, application.getVersion());
        assertEquals(submittedAt, application.getSubmittedAt());
        assertFalse(application.getUpdatedAt().isBefore(submittedAt));
    }

    // 撤回历史和重新提交可关联同一申请，并保留不同记录及状态。
    // Withdrawn history and resubmissions share an application while retaining distinct records and states.
    @Test
    void databaseRetainsWithdrawnClaimWhenAnotherIsSubmitted() {
        CourseApplication application = persistApplication();
        CourseFeeClaim old = new CourseFeeClaim(new BigDecimal("10"), application);
        entityManager.persist(old); entityManager.flush();
        int version = old.getVersion(); old.withdraw(); entityManager.flush();
        assertEquals(version + 1, old.getVersion());
        CourseFeeClaim replacement = new CourseFeeClaim(new BigDecimal("20"), application);
        entityManager.persist(replacement); entityManager.flush(); entityManager.clear();
        assertEquals(ClaimStatus.WITHDRAWN, entityManager.find(CourseFeeClaim.class, old.getClaimId()).getStatus());
        assertEquals(ClaimStatus.SUBMITTED, entityManager.find(CourseFeeClaim.class, replacement.getClaimId()).getStatus());
        assertNotEquals(old.getClaimId(), replacement.getClaimId());
    }

    private CourseApplication persistApplication() {
        Designation designation = DomainFixtures.designation();
        entityManager.persist(designation);
        Role role = new Role("staff-role", "Staff");
        entityManager.persist(role);
        Employee manager = new Employee("manager", "manager-test-hash", "Manager", "manager@example.com", "Manager", null, designation);
        entityManager.persist(manager);
        Employee employee = new Employee("staff", "staff-test-hash", "Staff", "staff@example.com", "Developer", manager, designation);
        employee.addRole(role);
        entityManager.persist(employee);
        EmployeeTrainingBalance balance = new EmployeeTrainingBalance(employee, new BigDecimal("1000"), new BigDecimal("10"), designation);
        entityManager.persist(balance);
        CourseCategory category = new CourseCategory(CourseCategoryName.INTERNAL, "INTERNAL");
        CourseDomain domain = new CourseDomain("TECH", CourseDomainName.TECHNOLOGY, true);
        TrainingProvider provider = DomainFixtures.provider();
        entityManager.persist(category);
        entityManager.persist(domain);
        entityManager.persist(provider);
        Course course = new Course("Persistence test course", category, domain, provider);
        entityManager.persist(course);
        CourseBatch batch = new CourseBatch(course, CourseBatchStatus.OPEN, LocalDate.of(2030, 1, 2),
                new BigDecimal("1.50"), new BigDecimal("100"), LocalTime.of(9, 0), 20);
        entityManager.persist(batch);
        CourseApplication application = new CourseApplication("Learn relevant skills", null, balance, batch);
        entityManager.persist(application);
        return application;
    }
}
