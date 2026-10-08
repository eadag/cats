package sg.edu.nus.iss.cats.service;

import static org.junit.jupiter.api.Assertions.*;
import java.math.BigDecimal;
import java.nio.file.*;
import java.time.*;
import java.util.*;
import java.util.concurrent.*;
import jakarta.persistence.OptimisticLockException;
import sg.edu.nus.iss.cats.service.support.TrainingTime;
import org.junit.jupiter.api.*;
import org.junit.jupiter.api.function.Executable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Primary;
import org.springframework.context.annotation.Import;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionStatus;
import org.springframework.transaction.support.*;
import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import sg.edu.nus.iss.cats.entity.*;
import sg.edu.nus.iss.cats.enums.*;
import sg.edu.nus.iss.cats.service.security.CurrentEmployeeProvider;
import sg.edu.nus.iss.cats.service.calculation.TrainingDayCalculator;
import sg.edu.nus.iss.cats.service.storage.AttachmentStorage;
import sg.edu.nus.iss.cats.service.model.AttachmentUpload;

@SpringBootTest(properties = {
    "spring.datasource.url=jdbc:h2:mem:service-tests;MODE=MySQL;DATABASE_TO_LOWER=TRUE;DB_CLOSE_DELAY=-1",
    "cats.storage.location=${java.io.tmpdir}/cats-service-test-attachments"
})
@ActiveProfiles("test")
@Import(ServiceIntegrationTests.IdentityConfiguration.class)
class ServiceIntegrationTests {
    @TestConfiguration
    static class IdentityConfiguration {
        @Bean @Primary
        TestIdentity testIdentity() { return new TestIdentity(); }
        @Bean @Primary
        TestTime testTime() { return new TestTime(); }
    }
    static class TestIdentity implements CurrentEmployeeProvider {
        private final ThreadLocal<Long> current = new ThreadLocal<>();
        // 返回当前测试线程的员工 ID。
        // Return the employee ID for the current test thread.
        public Long getCurrentEmployeeId() { return current.get(); }
        private final ThreadLocal<LoginMode> mode = new ThreadLocal<>();

        // 返回测试明确指定的入口，不根据员工拥有的全部角色推断。
        // Return the explicitly chosen test entrance without inferring it from all assigned roles.
        @Override public LoginMode getCurrentLoginMode() { return mode.get(); }

        // 普通员工及经理默认使用 Staff 入口。
        // Staff and managers use the Staff entrance by default.
        void use(Long id) { use(id, LoginMode.STAFF); }

        // 显式设置测试身份及入口；真实 HTTP 的退出要求由认证集成测试验证。
        // Set test identity and entrance explicitly; authentication integration tests verify real HTTP logout requirements.
        void use(Long id, LoginMode loginMode) { current.set(id); mode.set(loginMode); }
    }
    static class TestTime extends TrainingTime {
        private LocalDateTime value = LocalDateTime.of(2030, 1, 3, 10, 0);
        @Override public LocalDate today() { return value.toLocalDate(); }
        @Override public LocalDateTime now() { return value; }
        void use(LocalDate date) { value = date.atTime(10, 0); }
    }
    @Autowired TestTime time;
    @Autowired CourseBatchService batches;
    @Autowired CourseApplicationService applications;
    @Autowired CourseFeeClaimService claims;
    @Autowired ClaimAttachmentService attachmentService;
    @Autowired EmployeeService employees;
    @Autowired TestIdentity identity;
    @Autowired PlatformTransactionManager transactions;
    @PersistenceContext EntityManager em;
    @Autowired CourseService courses;
    @Autowired TrainingProviderService providers;
    @Autowired EmployeeTrainingBalanceService balances;
    @Autowired DesignationService designations;
    @Autowired PublicHolidayService holidays;
    @Autowired TrainingDayCalculator calculator;
    @Autowired AttachmentStorage storage;
    Long adminId, staffId, categoryId, domainId, providerId;

    @BeforeEach
    void setup() {
        time.use(LocalDate.of(2030, 1, 3));
        new TransactionTemplate(transactions).execute(new TransactionCallback<Void>() {
            @Override public Void doInTransaction(TransactionStatus status) {
                for (String table : List.of("ClaimAttachment", "CourseFeeClaim", "CourseApplication", "CourseBatch", "Course", "EmployeeTrainingBalance"))
                    em.createQuery("delete from " + table).executeUpdate();
                em.createNativeQuery("delete from employee_role").executeUpdate();
                em.createNativeQuery("update employee set reporting_manager_id = null").executeUpdate();
                for (String table : List.of("Employee", "Role", "Designation", "CourseCategory", "CourseDomain", "TrainingProvider", "PublicHoliday"))
                    em.createQuery("delete from " + table).executeUpdate();
                Designation designation = new Designation("Professional", new BigDecimal("1000"), new BigDecimal("10"));
                em.persist(designation);
                Role adminRole = new Role("admin", "Admin"), staffRole = new Role("staff", "Staff"), managerRole = new Role("manager", "Manager");
                em.persist(adminRole); em.persist(staffRole); em.persist(managerRole);
                Employee admin = new Employee("admin", "test-hash", "Admin", "admin@example.com", "Admin", null, designation);
                admin.addRole(adminRole); admin.addRole(managerRole); em.persist(admin); adminId = admin.getEmployeeId();
                Employee staff = new Employee("staff", "test-hash", "Staff", "staff@example.com", "Developer", admin, designation);
                staff.addRole(staffRole); em.persist(staff); staffId = staff.getEmployeeId();
                CourseCategory category = new CourseCategory(CourseCategoryName.EXTERNAL, "EXT"); em.persist(category); categoryId = category.getCategoryId();
                CourseDomain domain = new CourseDomain("TECH", CourseDomainName.TECHNOLOGY, true); em.persist(domain); domainId = domain.getDomainId();
                TrainingProvider provider = new TrainingProvider("Provider", "test@example.com", "123", "https://example.com");
                em.persist(provider); providerId = provider.getProviderId();
                return null;
            }
        });
        identity.use(adminId, LoginMode.ADMIN);
    }

    @Test
    void courseWritesCommitAndStaffCannotMaintainCatalogue() {
        Course course = courses.createCourse("Java", categoryId, domainId, providerId, new BigDecimal("100"), java.math.BigDecimal.ONE);
        courses.deactivateCourse(course.getCourseId());
        assertFalse(courses.getCourseById(course.getCourseId()).getIsActive());
        courses.activateCourse(course.getCourseId());
        assertTrue(courses.getCourseById(course.getCourseId()).getIsActive());
        identity.use(staffId);
        assertEquals(1, courses.searchActiveCourses("   ").size());
        assertThrows(SecurityException.class, new Executable() {
            @Override public void execute() { courses.deactivateCourse(course.getCourseId()); }
        });
    }

    @Test
    void failedUpdateRollsBackPreviousFieldChanges() {
        Course course = courses.createCourse("Java", categoryId, domainId, providerId, new BigDecimal("100"), java.math.BigDecimal.ONE);
        assertThrows(IllegalArgumentException.class, new Executable() {
            @Override public void execute() { providers.updateProvider(providerId, "Changed", "", "123", "https://example.com"); }
        });
        assertEquals("Provider", providers.getProviderById(providerId).getProviderName());
        assertEquals("Java", courses.getCourseById(course.getCourseId()).getCourseName());
    }

    @Test
    void balanceInitializationDoesNotAllowASecondAllocation() {
        balances.initializeBalance(staffId);
        assertThrows(IllegalStateException.class, new Executable() {
            @Override public void execute() { balances.initializeBalance(staffId); }
        });
        identity.use(staffId);
        assertEquals(0, new BigDecimal("1000").compareTo(balances.getMyBalance().getRemainingBalance()));
    }

    @Test
    void overlappingHolidaysAndWeekendAreCountedOnce() {
        holidays.createHoliday("First", LocalDate.of(2030, 1, 7), 2);
        holidays.createHoliday("Second", LocalDate.of(2030, 1, 8), 1);
        assertEquals(3, calculator.countWorkingDays(LocalDate.of(2030, 1, 4), LocalDate.of(2030, 1, 10)));
    }

    @Test
    void fileIsRemovedWhenDatabaseTransactionRollsBack() {
        String key = new TransactionTemplate(transactions).execute(new TransactionCallback<String>() {
            @Override public String doInTransaction(TransactionStatus status) {
                String stored = storage.store(new AttachmentUpload(AttachmentType.RECEIPT, "receipt.pdf", "application/pdf", "%PDF-test".getBytes()));
                status.setRollbackOnly(); return stored;
            }
        });
        assertThrows(IllegalStateException.class, new Executable() {
            @Override public void execute() { storage.read(key); }
        });
    }

    @Test
    void submissionApprovalAndCancellationReserveAndRestoreExactlyOnce() {
        CourseBatch batch = newBatch("500", LocalDate.of(2030, 1, 7), "3");
        CourseApplication application = submit(batch);
        assertMoney("500", balances.getMyBalance().getRemainingBalance());
        assertMoney("7", balances.getMyBalance().getRemainingDays());
        identity.use(adminId, LoginMode.STAFF);
        application = applications.approveApplication(application.getApplicationId(), "Relevant training", application.getVersion());
        identity.use(staffId);
        assertMoney("500", balances.getMyBalance().getRemainingBalance());
        final Long id = application.getApplicationId();
        final Integer stale = application.getVersion() - 1;
        assertThrows(OptimisticLockException.class, new Executable() {
            @Override public void execute() { applications.cancelApplication(id, stale); }
        });
        CourseApplication cancelled = applications.cancelApplication(id, application.getVersion());
        assertEquals(ApplicationStatus.CANCELLED, cancelled.getApplicationStatus());
        assertMoney("1000", balances.getMyBalance().getRemainingBalance());
        assertMoney("10", balances.getMyBalance().getRemainingDays());
        assertThrows(IllegalStateException.class, new Executable() {
            @Override public void execute() { applications.cancelApplication(id, cancelled.getVersion()); }
        });
        assertMoney("1000", balances.getMyBalance().getRemainingBalance());
    }

    @Test
    void pendingWithdrawalAndRejectionReleaseTheirReservations() {
        CourseBatch batch = newBatch("200", LocalDate.of(2030, 1, 7), "1");
        CourseApplication application = submit(batch);
        CourseApplication withdrawn = applications.withdrawApplication(application.getApplicationId(), application.getVersion());
        assertEquals(ApplicationStatus.DELETED, withdrawn.getApplicationStatus());
        assertMoney("1000", balances.getMyBalance().getRemainingBalance());
        application = applications.submitApplication(batch.getBatchId(), "Try another justification", null);
        identity.use(adminId, LoginMode.STAFF);
        CourseApplication rejected = applications.rejectApplication(application.getApplicationId(), "Not required this year", application.getVersion());
        assertEquals(ApplicationStatus.REJECTED, rejected.getApplicationStatus());
        identity.use(staffId);
        assertMoney("1000", balances.getMyBalance().getRemainingBalance());
    }

    @Test
    void noSnapshotDesignProtectsFeesAndCalendarButAllowsUnrelatedHolidays() {
        CourseBatch batch = newBatch("500", LocalDate.of(2030, 1, 7), "3");
        CourseApplication application = submit(batch);
        identity.use(adminId, LoginMode.ADMIN);
        assertThrows(IllegalStateException.class, new Executable() {
            @Override public void execute() {
                courses.updateCourse(batch.getCourse().getCourseId(), "Updated", categoryId, domainId, providerId, new BigDecimal("600"), java.math.BigDecimal.ONE);
            }
        });
        assertThrows(IllegalStateException.class, new Executable() {
            @Override public void execute() { holidays.createHoliday("Changed calendar", LocalDate.of(2030, 1, 8), 1); }
        });
        assertTrue(holidays.getAllHolidays().isEmpty());
        holidays.createHoliday("Unrelated holiday", LocalDate.of(2030, 2, 4), 1);
        identity.use(staffId);
        applications.cancelApplication(application.getApplicationId(), application.getVersion());
        assertMoney("1000", balances.getMyBalance().getRemainingBalance());
        assertMoney("10", balances.getMyBalance().getRemainingDays());
    }

    // 分类切换更新所有批次；切回收费类别后必须重新设定正费用。
    // Category changes reset every batch; switching back requires an explicit positive fee.
    @Test
    void internalCategoryResetsAllFeesAndExternalFeesCanBeEditedAgain() {
        CourseBatch first = newBatch("100", LocalDate.of(2030, 1, 7), "1");
        Long courseId = first.getCourse().getCourseId();
        CourseBatch second = batches.createBatch(courseId, LocalDate.of(2030, 1, 8), LocalTime.of(9, 0), 20);
        courses.updateCourse(courseId, "Internal course", internalCategory(), domainId, providerId, new BigDecimal("999"), java.math.BigDecimal.ONE);
        assertMoney("0", batches.getCourseBatchById(first.getBatchId()).getCourseFee());
        assertMoney("0", batches.getCourseBatchById(second.getBatchId()).getCourseFee());
        assertThrows(IllegalArgumentException.class, new Executable() {
            @Override public void execute() { courses.updateCourse(courseId, "Paid", categoryId, domainId, providerId, BigDecimal.ZERO, java.math.BigDecimal.ONE); }
        });
        courses.updateCourse(courseId, "External again", categoryId, domainId, providerId, new BigDecimal("150"), java.math.BigDecimal.ONE);
        assertMoney("150", batches.getCourseBatchById(first.getBatchId()).getCourseFee());
        assertMoney("150", batches.getCourseBatchById(second.getBatchId()).getCourseFee());
        balances.initializeBalance(staffId); identity.use(staffId);
        applications.submitApplication(first.getBatchId(), "Learn", null); identity.use(adminId, LoginMode.ADMIN);
        assertThrows(IllegalStateException.class, new Executable() {
            @Override public void execute() { courses.updateCourse(courseId, "Paid", categoryId, domainId, providerId, new BigDecimal("200"), java.math.BigDecimal.ONE); }
        });
        assertMoney("150", batches.getCourseBatchById(second.getBatchId()).getCourseFee());
    }

    // 申请历史禁止分类变更，避免把已预占的收费批次变成免费。
    // Application history blocks category changes so reserved fees cannot be rewritten as free.
    @Test
    void categoryChangesCannotRewriteReservedFees() {
        CourseBatch batch = newBatch("100", LocalDate.of(2030, 1, 7), "1");
        Long internalId = internalCategory();
        submit(batch); identity.use(adminId, LoginMode.ADMIN);
        assertThrows(IllegalStateException.class, new Executable() {
            @Override public void execute() { courses.updateCourse(batch.getCourse().getCourseId(), "Internal", internalId, domainId, providerId, new BigDecimal("100"), java.math.BigDecimal.ONE); }
        });
        assertMoney("100", batches.getCourseBatchById(batch.getBatchId()).getCourseFee());
    }

    // 半天规则不能通过课程分类编辑绕过。
    // Course category editing must not bypass the internal-only half-day rule.
    @Test
    void halfDayCourseCannotSwitchToExternalUntilDurationIsAdjusted() {
        Course course = courses.createCourse("Internal", internalCategory(), domainId, providerId, new BigDecimal("100"), new BigDecimal("0.5"));
        CourseBatch batch = batches.createBatch(course.getCourseId(), LocalDate.of(2030, 1, 7), LocalTime.of(9, 0), 20);
        assertThrows(IllegalArgumentException.class, new Executable() {
            @Override public void execute() { courses.updateCourse(course.getCourseId(), "External", categoryId, domainId, providerId, new BigDecimal("100"), new BigDecimal("0.5")); }
        });
        assertMoney("0", batches.getCourseBatchById(batch.getBatchId()).getCourseFee());
        assertEquals("Internal", courses.getCourseById(course.getCourseId()).getCourseName());
    }

    // 多个批次只能继承一个课程时长，已有申请后不能改动历史计算依据。
    // Batches inherit one duration; application history freezes the calculation inputs.
    @Test
    void sharedDurationUpdatesEveryBatchAndThenLocksWithHistory() {
        Course course = courses.createCourse("Internal shared", internalCategory(), domainId, providerId, BigDecimal.ZERO, BigDecimal.ONE);
        Long id = course.getCourseId();
        CourseBatch first = batches.createBatch(id, LocalDate.of(2030, 1, 7), LocalTime.of(9, 0), 20);
        CourseBatch second = batches.createBatch(id, LocalDate.of(2030, 1, 14), LocalTime.of(9, 0), 20);
        courses.updateCourse(id, "Internal shared", course.getCourseCategory().getCategoryId(), domainId, providerId, BigDecimal.ZERO, new BigDecimal("1.5"));
        assertMoney("1.5", batches.getCourseBatchById(first.getBatchId()).getDuration());
        assertMoney("1.5", batches.getCourseBatchById(second.getBatchId()).getDuration());
        CourseApplication application = submit(first);
        assertMoney("8.5", balances.getMyBalance().getRemainingDays());
        identity.use(adminId, LoginMode.ADMIN);
        assertThrows(IllegalStateException.class, new Executable() {
            @Override public void execute() { courses.updateCourse(id, "Internal shared", course.getCourseCategory().getCategoryId(), domainId, providerId, BigDecimal.ZERO, new BigDecimal("2.5")); }
        });
        identity.use(staffId);
        applications.cancelApplication(application.getApplicationId(), application.getVersion());
        assertMoney("10", balances.getMyBalance().getRemainingDays());
    }

    // 内部一天半和两天半计算结束日并准确扣减，非内部任何半天增量都被拒绝。
    // Internal 1.5/2.5-day courses calculate endpoints and allowance exactly; paid categories reject fractional spans.
    @Test
    void multiDayInternalFractionsAreSupportedAndOtherCategoriesRejectThem() {
        Long internalId = internalCategory();
        for (String duration : List.of("1.5", "2.5")) {
            Course course = courses.createCourse("Internal " + duration, internalId, domainId, providerId, BigDecimal.ZERO, new BigDecimal(duration));
            CourseBatch batch = batches.createBatch(course.getCourseId(), LocalDate.of(2030, 1, 7), LocalTime.of(9, 0), 20);
            assertMoney(duration, batches.getTrainingDays(batch.getBatchId()));
            assertEquals(LocalDate.of(2030, 1, duration.equals("1.5") ? 8 : 9), calculator.endDate(batch));
            assertThrows(IllegalArgumentException.class, new Executable() {
                @Override public void execute() { courses.createCourse("Invalid external", categoryId, domainId, providerId, new BigDecimal("100"), new BigDecimal(duration)); }
            });
        }
        Course course = courses.createCourse("Category change", internalId, domainId, providerId, BigDecimal.ZERO, new BigDecimal("1.5"));
        courses.updateCourse(course.getCourseId(), "External", categoryId, domainId, providerId, new BigDecimal("100"), new BigDecimal("2"));
        assertMoney("2", courses.getCourseById(course.getCourseId()).getDuration());
        assertThrows(IllegalArgumentException.class, new Executable() {
            @Override public void execute() { courses.createCourse("Quarter day", internalId, domainId, providerId, BigDecimal.ZERO, new BigDecimal("1.25")); }
        });
    }

    // 半天只扣末日的一半，周末和中间假期仍然排除。
    // Deduct half only from the final working date, still excluding weekends and intervening holidays.
    @Test
    void fractionalCalendarSpanExcludesWeekendsAndHolidays() {
        Long internalId = internalCategory();
        Course course = courses.createCourse("Weekend span", internalId, domainId, providerId, BigDecimal.ZERO, new BigDecimal("4.5"));
        CourseBatch batch = batches.createBatch(course.getCourseId(), LocalDate.of(2030, 1, 4), LocalTime.of(9, 0), 20);
        assertEquals(LocalDate.of(2030, 1, 8), calculator.endDate(batch));
        assertMoney("2.5", batches.getTrainingDays(batch.getBatchId()));
        holidays.createHoliday("Middle holiday", LocalDate.of(2030, 1, 7), 1);
        assertMoney("1.5", batches.getTrainingDays(batch.getBatchId()));
        assertThrows(IllegalArgumentException.class, new Executable() {
            @Override public void execute() { courses.updateCourse(course.getCourseId(), "Weekend span", internalId, domainId, providerId, BigDecimal.ZERO, new BigDecimal("1.5")); }
        });
        assertMoney("4.5", courses.getCourseById(course.getCourseId()).getDuration());
    }

    // 建立隔离的内部培训分类，测试不修改真实数据库。
    // Create an isolated internal category without touching the live database.
    private Long internalCategory() {
        return new TransactionTemplate(transactions).execute(new TransactionCallback<Long>() {
            @Override public Long doInTransaction(TransactionStatus status) {
                CourseCategory category = new CourseCategory(CourseCategoryName.INTERNAL, "INT");
                em.persist(category); return category.getCategoryId();
            }
        });
    }

    @Test
    void halfDayIsInternalOnlyAndNewBatchesStartOpen() {
        CourseBatch external = newBatch("100", LocalDate.of(2030, 1, 7), "1");
        assertEquals(CourseBatchStatus.OPEN, external.getBatchStatus());
        final Long internalCategory = new TransactionTemplate(transactions).execute(new TransactionCallback<Long>() {
            @Override public Long doInTransaction(TransactionStatus status) {
                CourseCategory category = new CourseCategory(CourseCategoryName.INTERNAL, "INT");
                em.persist(category); return category.getCategoryId();
            }
        });
        Course internalCourse = courses.createCourse("Internal", internalCategory, domainId, providerId, new BigDecimal("100"), new BigDecimal("0.5"));
        CourseBatch internal = batches.createBatch(internalCourse.getCourseId(), LocalDate.of(2030, 1, 8), LocalTime.of(9, 0), 20);
        assertThrows(IllegalArgumentException.class, new Executable() {
            @Override public void execute() {
                courses.createCourse("Invalid external half day", categoryId, domainId, providerId, new BigDecimal("100"), new BigDecimal("1.5"));
            }
        });
        submit(internal);
        assertMoney("1000", balances.getMyBalance().getRemainingBalance());
        assertMoney("9.5", balances.getMyBalance().getRemainingDays());
    }

    @Test
    void managersCanSubmitButCannotApproveThemselvesOrMaintainWithoutAdminRole() {
        CourseBatch batch = newBatch("100", LocalDate.of(2030, 1, 7), "1");
        balances.initializeBalance(adminId);
        identity.use(adminId, LoginMode.STAFF);
        CourseApplication own = applications.submitApplication(batch.getBatchId(), "Manager personal training", null);
        assertThrows(SecurityException.class, new Executable() {
            @Override public void execute() { applications.approveApplication(own.getApplicationId(), "Self approval", own.getVersion()); }
        });
        final Long managerId = new TransactionTemplate(transactions).execute(new TransactionCallback<Long>() {
            @Override public Long doInTransaction(TransactionStatus status) {
                Employee manager = new Employee("other-manager", "test-hash", "Manager", "m@example.com", "Manager", null, em.find(Employee.class, adminId).getDesignation());
                manager.addRole(em.find(sg.edu.nus.iss.cats.entity.Role.class, "manager"));
                em.persist(manager); return manager.getEmployeeId();
            }
        });
        identity.use(adminId, LoginMode.ADMIN);
        balances.initializeBalance(managerId);
        identity.use(managerId);
        CourseApplication managerRequest = applications.submitApplication(batch.getBatchId(), "Manager learning", null);
        assertEquals(ApplicationStatus.APPLIED, managerRequest.getApplicationStatus());
        assertThrows(SecurityException.class, new Executable() {
            @Override public void execute() { batches.closeRegistration(batch.getBatchId()); }
        });
        assertThrows(SecurityException.class, new Executable() {
            @Override public void execute() { applications.getApplicationById(own.getApplicationId()); }
        });
    }

    @Test
    void invalidDatesOverlapsAndClosedBatchesCannotReserveAnything() {
        CourseBatch first = newBatch("100", LocalDate.of(2030, 1, 7), "3");
        CourseBatch overlap = newBatch("100", LocalDate.of(2030, 1, 8), "1");
        CourseBatch closed = newBatch("100", LocalDate.of(2030, 1, 14), "1");
        batches.closeRegistration(closed.getBatchId());
        final Long courseId = first.getCourse().getCourseId();
        assertThrows(IllegalArgumentException.class, new Executable() {
            @Override public void execute() { batches.createBatch(courseId, LocalDate.of(2030, 12, 31), LocalTime.of(9, 0), 20); }
        });
        submit(first);
        assertThrows(IllegalStateException.class, new Executable() {
            @Override public void execute() { applications.submitApplication(overlap.getBatchId(), "Overlap", null); }
        });
        assertThrows(IllegalStateException.class, new Executable() {
            @Override public void execute() { applications.submitApplication(closed.getBatchId(), "Closed", null); }
        });
        assertMoney("900", balances.getMyBalance().getRemainingBalance());
        assertEquals(1, applications.getMyApplications().size());
    }

    @Test
    void batchCancellationReleasesEveryActiveReservation() {
        CourseBatch batch = newBatch("100", LocalDate.of(2030, 1, 7), "1");
        CourseApplication application = submit(batch);
        identity.use(adminId, LoginMode.ADMIN);
        batches.cancelBatch(batch.getBatchId());
        identity.use(staffId);
        assertEquals(ApplicationStatus.CANCELLED, applications.getApplicationById(application.getApplicationId()).getApplicationStatus());
        assertMoney("1000", balances.getMyBalance().getRemainingBalance());
        assertMoney("10", balances.getMyBalance().getRemainingDays());
    }

    @Test
    void reimbursementReturnsOnlyTheDifferenceAndOnlyOnce() {
        CourseApplication application = completedApplication();
        CourseFeeClaim claim = claims.submitClaim(application.getApplicationId(), new BigDecimal("450"), true, evidence());
        assertEquals(2, attachmentService.getAttachments(claim.getClaimId()).size());
        assertThrows(IllegalStateException.class, new Executable() {
            @Override public void execute() { claims.submitClaim(application.getApplicationId(), new BigDecimal("450"), true, evidence()); }
        });
        identity.use(adminId, LoginMode.STAFF);
        claims.approveClaim(claim.getClaimId(), "Evidence checked", claim.getVersion());
        identity.use(adminId, LoginMode.ADMIN);
        claims.markReimbursed(claim.getClaimId(), time.now());
        identity.use(staffId);
        assertMoney("550", balances.getMyBalance().getRemainingBalance());
        assertMoney("9", balances.getMyBalance().getRemainingDays());
        identity.use(adminId, LoginMode.ADMIN);
        assertThrows(IllegalStateException.class, new Executable() {
            @Override public void execute() { claims.markReimbursed(claim.getClaimId(), time.now()); }
        });
        identity.use(staffId);
        assertMoney("550", balances.getMyBalance().getRemainingBalance());
    }

    @Test
    void failedClaimSubmissionRollsBackBothMetadataAndAlreadyWrittenFiles() throws Exception {
        CourseApplication application = completedApplication();
        long before = storedFileCount();
        List<AttachmentUpload> invalid = List.of(evidence().get(0),
                new AttachmentUpload(AttachmentType.COMPLETION_CERTIFICATE, "bad.pdf", "application/pdf", "not-a-pdf".getBytes()));
        assertThrows(IllegalArgumentException.class, new Executable() {
            @Override public void execute() { claims.submitClaim(application.getApplicationId(), new BigDecimal("450"), true, invalid); }
        });
        assertTrue(claims.getMyClaims().isEmpty());
        assertEquals(before, storedFileCount());
        assertThrows(IllegalArgumentException.class, new Executable() {
            @Override public void execute() { claims.submitClaim(application.getApplicationId(), new BigDecimal("450"), true, List.of(evidence().get(0))); }
        });
    }

    @Test
    void concurrentSubmissionsCannotSpendTheSameBudgetTwice() throws Exception {
        final CourseBatch first = newBatch("600", LocalDate.of(2030, 1, 7), "1");
        final CourseBatch second = newBatch("600", LocalDate.of(2030, 1, 8), "1");
        balances.initializeBalance(staffId);
        final CountDownLatch ready = new CountDownLatch(2);
        final CountDownLatch start = new CountDownLatch(1);
        ExecutorService executor = Executors.newFixedThreadPool(2);
        try {
            List<Future<Boolean>> results = new ArrayList<>();
            for (final Long batchId : List.of(first.getBatchId(), second.getBatchId())) {
                results.add(executor.submit(new Callable<Boolean>() {
                    @Override public Boolean call() throws Exception {
                        identity.use(staffId); ready.countDown();
                        if (!start.await(10, TimeUnit.SECONDS)) throw new IllegalStateException("Test timed out");
                        try { applications.submitApplication(batchId, "Concurrent request", null); return true; }
                        catch (IllegalStateException | org.springframework.dao.DataAccessException error) { return false; }
                    }
                }));
            }
            assertTrue(ready.await(10, TimeUnit.SECONDS)); start.countDown();
            int succeeded = 0;
            for (Future<Boolean> result : results) if (result.get(20, TimeUnit.SECONDS)) succeeded++;
            assertEquals(1, succeeded);
        } finally { start.countDown(); executor.shutdownNow(); }
        identity.use(staffId);
        assertMoney("400", balances.getMyBalance().getRemainingBalance());
        assertMoney("9", balances.getMyBalance().getRemainingDays());
        assertEquals(1, applications.getMyApplications().size());
    }

    // 编辑保留课程和额度，替换附件后删除旧文件，并拒绝旧页面版本。
    // Editing retains the course and allowance, removes replaced files and rejects stale page versions.
    @Test
    void editPendingClaimReplacesEvidenceAtomicallyAndChecksVersion() throws Exception {
        CourseApplication application = completedApplication();
        CourseFeeClaim claim = claims.submitClaim(application.getApplicationId(), new BigDecimal("450"), true, evidence());
        long before = storedFileCount();
        String oldKey = attachmentService.getAttachments(claim.getClaimId()).get(0).getStorageKey();
        CourseFeeClaim updated = claims.updateClaim(claim.getClaimId(), new BigDecimal("420"), claim.getVersion(),
            List.of(new AttachmentUpload(AttachmentType.RECEIPT, "corrected.pdf", "application/pdf", "%PDF-corrected".getBytes())));
        assertMoney("420", updated.getClaimAmount()); assertEquals(ClaimStatus.SUBMITTED, updated.getStatus());
        assertTrue(updated.getVersion() > claim.getVersion());
        assertEquals(2, attachmentService.getAttachments(claim.getClaimId()).size());
        assertEquals(before, storedFileCount());
        assertFalse(Files.exists(Path.of(System.getProperty("java.io.tmpdir"), "cats-service-test-attachments", oldKey)));
        assertMoney("500", balances.getMyBalance().getRemainingBalance());
        assertThrows(OptimisticLockException.class, new Executable() {
            @Override public void execute() { claims.updateClaim(claim.getClaimId(), BigDecimal.TEN, claim.getVersion(), List.of()); }
        });
        assertThrows(IllegalArgumentException.class, new Executable() {
            @Override public void execute() { claims.updateClaim(updated.getClaimId(), new BigDecimal("501"), updated.getVersion(), List.of()); }
        });
    }

    // 坏附件使金额和替换全部回滚，保留原文件并清理已经上传的新文件。
    // Invalid evidence rolls back amounts and replacements, preserving originals and cleaning newly written files.
    @Test
    void failedEditRetainsOriginalFilesAndAmount() throws Exception {
        CourseApplication application = completedApplication();
        CourseFeeClaim claim = claims.submitClaim(application.getApplicationId(), new BigDecimal("450"), true, evidence());
        long before = storedFileCount();
        List<ClaimAttachment> originals = attachmentService.getAttachments(claim.getClaimId());
        List<AttachmentUpload> invalid = List.of(evidence().get(0), new AttachmentUpload(AttachmentType.COMPLETION_CERTIFICATE, "bad.pdf", "application/pdf", "bad".getBytes()));
        assertThrows(IllegalArgumentException.class, new Executable() {
            @Override public void execute() { claims.updateClaim(claim.getClaimId(), BigDecimal.TEN, claim.getVersion(), invalid); }
        });
        assertMoney("450", claims.getClaimById(claim.getClaimId()).getClaimAmount());
        assertEquals(before, storedFileCount());
        for (ClaimAttachment item : originals) assertTrue(storage.read(item.getStorageKey()).length > 0);
    }

    // 撤回后原记录与附件保留，重新提交获得新 ID，重复有效报销仍被拒绝。
    // Withdrawal retains the old record and evidence; resubmission gets a new ID and duplicate active claims remain forbidden.
    @Test
    void withdrawalRetainsHistoryAndAllowsOneResubmissionWithoutRefunds() {
        CourseApplication application = completedApplication();
        CourseFeeClaim claim = claims.submitClaim(application.getApplicationId(), new BigDecimal("450"), true, evidence());
        identity.use(adminId, LoginMode.STAFF);
        assertThrows(SecurityException.class, new Executable() {
            @Override public void execute() { claims.withdrawClaim(claim.getClaimId(), claim.getVersion()); }
        });
        assertThrows(SecurityException.class, new Executable() {
            @Override public void execute() { claims.updateClaim(claim.getClaimId(), BigDecimal.TEN, claim.getVersion(), List.of()); }
        });
        identity.use(staffId);
        CourseFeeClaim withdrawn = claims.withdrawClaim(claim.getClaimId(), claim.getVersion());
        assertEquals(ClaimStatus.WITHDRAWN, withdrawn.getStatus());
        assertEquals(2, attachmentService.getAttachments(claim.getClaimId()).size());
        assertMoney("500", balances.getMyBalance().getRemainingBalance()); assertMoney("9", balances.getMyBalance().getRemainingDays());
        assertThrows(IllegalStateException.class, new Executable() {
            @Override public void execute() { claims.updateClaim(withdrawn.getClaimId(), BigDecimal.TEN, withdrawn.getVersion(), List.of()); }
        });
        CourseFeeClaim replacement = claims.submitClaim(application.getApplicationId(), new BigDecimal("400"), true, evidence());
        assertNotEquals(claim.getClaimId(), replacement.getClaimId()); assertEquals(2, claims.getMyClaims().size());
        assertThrows(IllegalStateException.class, new Executable() {
            @Override public void execute() { claims.submitClaim(application.getApplicationId(), BigDecimal.TEN, true, evidence()); }
        });
        identity.use(adminId, LoginMode.STAFF); CourseFeeClaim approved = claims.approveClaim(replacement.getClaimId(), "Checked", replacement.getVersion());
        identity.use(staffId);
        assertThrows(IllegalStateException.class, new Executable() {
            @Override public void execute() { claims.withdrawClaim(approved.getClaimId(), approved.getVersion()); }
        });
        assertThrows(IllegalStateException.class, new Executable() {
            @Override public void execute() { claims.updateClaim(approved.getClaimId(), BigDecimal.TEN, approved.getVersion(), List.of()); }
        });
    }

    // 唯一限制移到业务层后，两个并发提交仍只能创建一条有效报销。
    // After moving uniqueness into the business layer, concurrent submissions still create only one active claim.
    @Test
    void concurrentClaimSubmissionsCreateOnlyOneActiveClaim() throws Exception {
        final Long applicationId = completedApplication().getApplicationId();
        final CountDownLatch ready = new CountDownLatch(2);
        final CountDownLatch start = new CountDownLatch(1);
        ExecutorService executor = Executors.newFixedThreadPool(2);
        try {
            List<Future<Boolean>> results = new ArrayList<>();
            for (int i = 0; i < 2; i++) {
                results.add(executor.submit(new Callable<Boolean>() {
                    // 每个线程模拟同一员工同时提交，等待另一线程准备好。
                    // Simulate simultaneous submissions by the same employee after both threads are ready.
                    @Override public Boolean call() throws Exception {
                        identity.use(staffId); ready.countDown();
                        if (!start.await(10, TimeUnit.SECONDS)) throw new IllegalStateException("Test timed out");
                        try { claims.submitClaim(applicationId, new BigDecimal("400"), true, evidence()); return true; }
                        catch (IllegalStateException | org.springframework.dao.DataAccessException error) { return false; }
                    }
                }));
            }
            assertTrue(ready.await(10, TimeUnit.SECONDS)); start.countDown();
            int succeeded = 0;
            for (Future<Boolean> result : results) if (result.get(20, TimeUnit.SECONDS)) succeeded++;
            assertEquals(1, succeeded);
        } finally { start.countDown(); executor.shutdownNow(); }
        identity.use(staffId); assertEquals(1, claims.getMyClaims().size());
    }

    // 满员时不扣额度；撤回、拒绝和取消均释放名额，编辑和批准不重复占位。
    // Full batches do not charge allowance; withdrawal, rejection and cancellation free seats, while editing and approval retain them.
    @Test
    void batchCapacityTracksApplicationLifecycle() {
        CourseBatch batch = newBatch("100", LocalDate.of(2030, 1, 7), "1");
        setCapacity(batch, 1);
        Long other = capacityEmployee();
        balances.initializeBalance(staffId);
        identity.use(staffId);
        CourseApplication first = applications.submitApplication(batch.getBatchId(), "First", null);
        first = applications.updateApplication(first.getApplicationId(), "Edited", null, first.getVersion());
        identity.use(other);
        assertFull(batch);
        assertMoney("1000", balances.getMyBalance().getRemainingBalance());
        assertMoney("10", balances.getMyBalance().getRemainingDays());
        identity.use(staffId);
        applications.withdrawApplication(first.getApplicationId(), first.getVersion());
        identity.use(other);
        CourseApplication second = applications.submitApplication(batch.getBatchId(), "Second", null);
        identity.use(adminId);
        second = applications.approveApplication(second.getApplicationId(), "Approved", second.getVersion());
        identity.use(staffId); assertFull(batch);
        identity.use(other);
        applications.cancelApplication(second.getApplicationId(), second.getVersion());
        identity.use(staffId);
        CourseApplication third = applications.submitApplication(batch.getBatchId(), "Third", null);
        identity.use(adminId);
        applications.rejectApplication(third.getApplicationId(), "Reschedule", third.getVersion());
        identity.use(other);
        assertNotNull(applications.submitApplication(batch.getBatchId(), "Seat released", null).getApplicationId());
    }

    // 有申请历史仍可改容量，但不能降至已占用人数以下；失败后原容量不变。
    // Capacity remains editable with history, but cannot fall below occupancy; failures retain the original capacity.
    @Test
    void batchCapacityUpdatesProtectOccupiedSeats() {
        CourseBatch batch = newBatch("100", LocalDate.of(2030, 1, 7), "1");
        Long other = capacityEmployee();
        balances.initializeBalance(staffId);
        identity.use(staffId); applications.submitApplication(batch.getBatchId(), "First", null);
        identity.use(other); applications.submitApplication(batch.getBatchId(), "Second", null);
        identity.use(adminId, LoginMode.ADMIN);
        assertThrows(IllegalStateException.class, new Executable() {
            @Override public void execute() { setCapacity(batch, 1); }
        });
        assertEquals(20, batches.getCourseBatchById(batch.getBatchId()).getBatchSize());
        setCapacity(batch, 2);
        assertEquals(2, batches.getCourseBatchById(batch.getBatchId()).getBatchSize());
        setCapacity(batch, 3);
        for (final Integer invalid : Arrays.asList(null, 0, -1)) {
            assertThrows(IllegalArgumentException.class, new Executable() {
                @Override public void execute() { setCapacity(batch, invalid); }
            });
        }
        assertEquals(3, batches.getCourseBatchById(batch.getBatchId()).getBatchSize());
    }

    // 两个员工竞争最后一个名额时只允许一个提交成功，另一个不产生扣款或申请。
    // Only one of two employees can reserve the last seat; the loser creates no application or deduction.
    @Test
    void concurrentEmployeesCannotOverbookLastSeat() throws Exception {
        final CourseBatch batch = newBatch("100", LocalDate.of(2030, 1, 7), "1");
        setCapacity(batch, 1);
        Long other = capacityEmployee();
        balances.initializeBalance(staffId);
        final CountDownLatch ready = new CountDownLatch(2);
        final CountDownLatch start = new CountDownLatch(1);
        ExecutorService executor = Executors.newFixedThreadPool(2);
        try {
            List<Future<Boolean>> results = new ArrayList<>();
            for (final Long employeeId : List.of(staffId, other)) {
                results.add(executor.submit(new Callable<Boolean>() {
                    @Override public Boolean call() throws Exception {
                        identity.use(employeeId); ready.countDown();
                        if (!start.await(10, TimeUnit.SECONDS)) throw new IllegalStateException("Test timed out");
                        try { applications.submitApplication(batch.getBatchId(), "Last seat", null); return true; }
                        catch (IllegalStateException | org.springframework.dao.DataAccessException error) { return false; }
                    }
                }));
            }
            assertTrue(ready.await(10, TimeUnit.SECONDS)); start.countDown();
            int succeeded = 0;
            for (Future<Boolean> result : results) if (result.get(20, TimeUnit.SECONDS)) succeeded++;
            assertEquals(1, succeeded);
        } finally { start.countDown(); executor.shutdownNow(); }
        BigDecimal total = BigDecimal.ZERO;
        int count = 0;
        for (Long employeeId : List.of(staffId, other)) {
            identity.use(employeeId);
            total = total.add(balances.getMyBalance().getRemainingBalance());
            count += applications.getMyApplications().size();
        }
        assertMoney("1900", total);
        assertEquals(1, count);
    }

    // 创建另一位拥有足额预算的员工，用于隔离人数限制与余额限制。
    // Create another fully funded employee to distinguish capacity limits from budget limits.
    private Long capacityEmployee() {
        identity.use(adminId, LoginMode.ADMIN);
        Long designationId = designations.getAllDesignations().get(0).getDesignationId();
        Employee other = employees.createEmployee("other", "test-hash", "Other", "other@example.com",
                "Developer", designationId, adminId, Set.of("staff"));
        balances.initializeBalance(other.getEmployeeId());
        return other.getEmployeeId();
    }

    // 仅改变人数，保留原有时间及费用。
    // Change capacity alone while preserving the schedule and fee.
    private void setCapacity(CourseBatch batch, Integer capacity) {
        batches.updateBatch(batch.getBatchId(), batch.getStartDate(), batch.getStartTime(), capacity);
    }

    // 检查满员提示来自容量规则。
    // Verify that the rejection identifies the full batch.
    private void assertFull(CourseBatch batch) {
        IllegalStateException failure = assertThrows(IllegalStateException.class, new Executable() {
            @Override public void execute() { applications.submitApplication(batch.getBatchId(), "Full", null); }
        });
        assertTrue(failure.getMessage().contains("full"));
    }

    // 跨批次评价稳定分页，排除待审批和旧的未评分记录，不跨课程泄露内容。
    // Page reviews across batches, excluding pending/unrated records and isolating courses.
    @Test
    void namedCourseReviewsAreCompletedOnlyAndPageFourAtATime() {
        Course course = courses.createCourse("Reviewed course", categoryId, domainId, providerId, BigDecimal.TEN, BigDecimal.ONE);
        Course other = courses.createCourse("Other course", categoryId, domainId, providerId, BigDecimal.TEN, BigDecimal.ONE);
        balances.initializeBalance(staffId);
        java.util.List<Long> ids = new java.util.ArrayList<>();
        for (int index = 0; index < 7; index++) {
            time.use(LocalDate.of(2030, 1, 3)); identity.use(adminId, LoginMode.ADMIN);
            CourseBatch batch = batches.createBatch(course.getCourseId(), LocalDate.of(2030, 1, 7 + index + (index >= 5 ? 2 : 0)), LocalTime.of(9, 0), 20);
            identity.use(staffId);
            CourseApplication app = applications.submitApplication(batch.getBatchId(), "Learning", null);
            ids.add(app.getApplicationId());
            if (index == 6) continue;
            identity.use(adminId, LoginMode.STAFF);
            app = applications.approveApplication(app.getApplicationId(), "Approved", app.getVersion());
            identity.use(staffId); time.use(LocalDate.of(2030, 1, 20));
            applications.completeApplication(app.getApplicationId(), "Feedback " + index, index % 5 + 1, app.getVersion());
        }
        new TransactionTemplate(transactions).execute(new TransactionCallback<Void>() {
            @Override public Void doInTransaction(TransactionStatus status) {
                em.createNativeQuery("update course_application set complete_at = '2030-01-20 10:00:00' where application_status = 'COMPLETED'").executeUpdate();
                em.createNativeQuery("update course_application set satisfaction_rating = null where application_id = :id").setParameter("id", ids.get(5)).executeUpdate();
                return null;
            }
        });
        var first = courses.getCourseReviews(course.getCourseId(), 1);
        var second = courses.getCourseReviews(course.getCourseId(), 2);
        assertEquals(5, first.totalItems()); assertEquals(4, first.pageSize()); assertEquals(4, first.items().size());
        assertEquals("Staff", first.items().get(0).employeeName());
        assertEquals("Feedback 4", first.items().get(0).feedback()); assertEquals(5, first.items().get(0).rating());
        assertEquals("Feedback 3", first.items().get(1).feedback());
        assertEquals(1, second.items().size()); assertEquals("Feedback 0", second.items().get(0).feedback());
        assertTrue(courses.getCourseReviews(course.getCourseId(), 3).items().isEmpty());
        assertEquals(0, courses.getCourseReviews(other.getCourseId(), 1).totalItems());
        assertThrows(IllegalArgumentException.class, new Executable() {
            @Override public void execute() { courses.getCourseReviews(course.getCourseId(), 0); }
        });
        identity.use(adminId, LoginMode.ADMIN); courses.deactivateCourse(course.getCourseId()); identity.use(staffId);
        assertThrows(SecurityException.class, new Executable() {
            @Override public void execute() { courses.getCourseReviews(course.getCourseId(), 1); }
        });
    }

    private CourseBatch newBatch(String fee, LocalDate date, String duration) {
        identity.use(adminId, LoginMode.ADMIN);
        Course course = courses.createCourse("Course " + date, categoryId, domainId, providerId, new BigDecimal(fee), new BigDecimal(duration));
        return batches.createBatch(course.getCourseId(), date, LocalTime.of(9, 0), 20);
    }

    private CourseApplication submit(CourseBatch batch) {
        identity.use(adminId, LoginMode.ADMIN); balances.initializeBalance(staffId); identity.use(staffId);
        return applications.submitApplication(batch.getBatchId(), "Relevant to my job", null);
    }

    private CourseApplication completedApplication() {
        CourseBatch batch = newBatch("500", LocalDate.of(2030, 1, 7), "1");
        CourseApplication application = submit(batch);
        identity.use(adminId, LoginMode.STAFF);
        application = applications.approveApplication(application.getApplicationId(), "Approved for development", application.getVersion());
        identity.use(staffId); time.use(LocalDate.of(2030, 1, 8));
        return applications.completeApplication(application.getApplicationId(), "I learned useful skills", 4, application.getVersion());
    }

    private List<AttachmentUpload> evidence() {
        return List.of(new AttachmentUpload(AttachmentType.RECEIPT, "receipt.pdf", "application/pdf", "%PDF-receipt".getBytes()),
                new AttachmentUpload(AttachmentType.COMPLETION_CERTIFICATE, "certificate.pdf", "application/pdf", "%PDF-certificate".getBytes()));
    }

    private long storedFileCount() throws Exception {
        Path location = Path.of(System.getProperty("java.io.tmpdir"), "cats-service-test-attachments");
        if (!Files.exists(location)) return 0;
        try (java.util.stream.Stream<Path> paths = Files.list(location)) { return paths.count(); }
    }

    private void assertMoney(String expected, BigDecimal actual) {
        assertEquals(0, new BigDecimal(expected).compareTo(actual));
    }

}
