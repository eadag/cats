package sg.edu.nus.iss.cats.repository;

import static org.junit.jupiter.api.Assertions.*;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.List;

import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.annotation.Transactional;
import sg.edu.nus.iss.cats.entity.*;
import sg.edu.nus.iss.cats.enums.*;

/** 用真实持久化数据验证查询过滤和关联路径；不会连接开发 MySQL。 */
@SpringBootTest
@ActiveProfiles("test")
@Transactional
class RepositoryQueryTests {
    @PersistenceContext private EntityManager em;
    @Autowired private EmployeeRepository employees;
    @Autowired private CourseRepository courses;
    @Autowired private CourseCategoryRepository categories;
    @Autowired private CourseDomainRepository domains;
    @Autowired private CourseBatchRepository batches;
    @Autowired private CourseApplicationRepository applications;
    @Autowired private CourseFeeClaimRepository claims;
    @Autowired private ClaimAttachmentRepository attachments;
    @Autowired private PublicHolidayRepository holidays;

    private Employee manager;
    private Employee staff;
    private Employee outsider;
    private Course course;
    private CourseBatch batch;
    private Designation designation;

    @BeforeEach
    void setUp() {
        designation = persist(new Designation("Professional", new BigDecimal("2000"), new BigDecimal("10")));
        manager = employee("manager", null);
        staff = employee("staff", manager);
        outsider = employee("outsider", null);
        CourseCategory category = persist(new CourseCategory(CourseCategoryName.EXTERNAL, "EXTERNAL"));
        CourseDomain domain = persist(new CourseDomain("TECH", CourseDomainName.TECHNOLOGY, true));
        TrainingProvider provider = persist(new TrainingProvider("Provider", "p@example.com", "12345678", "https://example.com"));
        course = persist(new Course("Java Development", category, domain, provider, new BigDecimal("100"), java.math.BigDecimal.ONE));
        batch = persist(new CourseBatch(course, CourseBatchStatus.OPEN, LocalDate.of(2030, 1, 7), LocalTime.of(9, 0), 20));
    }

    // 汇总奖励按员工隔离，包含停用课程且不随等级修改改变。
    // Isolate totals by employee, retain inactive-course rewards and ignore later level changes.
    @Test
    void earnedLightningUsesPersistedPersonalCompletedRewards() {
        EmployeeTrainingBalance balance = persist(new EmployeeTrainingBalance(staff, new BigDecimal("2000"), new BigDecimal("10"), designation));
        EmployeeTrainingBalance other = persist(new EmployeeTrainingBalance(outsider, new BigDecimal("2000"), new BigDecimal("10"), designation));
        course.setDuration(new BigDecimal("4"));
        course.updatePresentation("Learn", CourseDifficulty.ADVANCED);
        CourseApplication first = new CourseApplication("Learn", null, balance, batch);
        first.approve(manager, "Approved"); first.complete("Useful", 1); persist(first);
        CourseApplication second = new CourseApplication("Learn", null, other, batch);
        second.approve(manager, "Approved"); second.complete("Useful", 5); persist(second);
        persist(new CourseApplication("Pending", null, balance, batch));
        course.updatePresentation("Learn", CourseDifficulty.BASIC);
        course.deactivate(); em.flush(); em.clear();
        assertEquals(5L, applications.sumEarnedLightning(staff.getEmployeeId()));
        assertEquals(5L, applications.sumEarnedLightning(outsider.getEmployeeId()));
        assertEquals(0L, applications.sumEarnedLightning(manager.getEmployeeId()));
    }

    // 按个人评分跨批次汇总，未评价和未完成记录不进入分母。
    // Aggregate individual scores across batches, excluding unrated and incomplete records.
    @Test
    void ratingsAggregateAcrossBatchesAndExcludeUnratedApplications() {
        EmployeeTrainingBalance balance = persist(new EmployeeTrainingBalance(staff, new BigDecimal("2000"), new BigDecimal("10"), designation));
        CourseBatch second = persist(new CourseBatch(course, CourseBatchStatus.OPEN, LocalDate.of(2030, 2, 4), LocalTime.of(9, 0), 20));
        int[] scores = {4, 4, 5};
        for (int i = 0; i < scores.length; i++) {
            CourseApplication item = new CourseApplication("Learn", null, balance, i == 2 ? second : batch);
            item.approve(manager, "Relevant"); item.complete("Useful", scores[i]); persist(item);
        }
        persist(new CourseApplication("Pending", null, balance, second));
        CourseApplication unrated = new CourseApplication("Legacy", null, balance, batch);
        unrated.approve(manager, "Relevant"); unrated.complete("Historical", 4); persist(unrated);
        em.flush();
        em.createNativeQuery("update course_application set satisfaction_rating = null where application_id = :id")
            .setParameter("id", unrated.getApplicationId()).executeUpdate();
        em.clear();
        var ratings = applications.summarizeRatings();
        assertEquals(1, ratings.size());
        assertEquals(3L, ratings.get(0).getRatingCount());
        assertEquals(13.0 / 3, ratings.get(0).getAverageRating(), 0.0001);
    }

    @Test
    void employeeQueriesFindAccountAndOnlyDirectReports() {
        employee("indirect", staff);
        assertEquals(staff.getEmployeeId(), employees.findByUsername("staff").orElseThrow().getEmployeeId());
        assertTrue(employees.existsByUsername("staff"));
        assertFalse(employees.existsByUsername("missing"));
        assertTrue(employees.findByUsername("missing").isEmpty());
        assertEquals(List.of(staff), employees.findByReportingManager_EmployeeId(manager.getEmployeeId()));
    }

    @Test
    void catalogQueriesExcludeInactiveCoursesAndOrderBatchTimes() {
        Course inactive = persist(new Course("Java Archived", course.getCourseCategory(), course.getCourseDomain(), course.getTrainingProvider(), new BigDecimal("100"), java.math.BigDecimal.ONE));
        inactive.deactivate();
        CourseBatch later = persist(new CourseBatch(course, CourseBatchStatus.OPEN, batch.getStartDate(), LocalTime.of(14, 0), 20));
        persist(new CourseBatch(course, CourseBatchStatus.CLOSED, batch.getStartDate(), LocalTime.of(8, 0), 20));
        assertEquals(List.of(course), courses.findByCourseNameContainingIgnoreCaseAndIsActiveTrue("JAVA"));
        assertEquals(List.of(course), courses.findByCourseCategory_CategoryIdAndIsActiveTrue(course.getCourseCategory().getCategoryId()));
        assertEquals(List.of(course), courses.findByCourseDomain_DomainIdAndIsActiveTrue(course.getCourseDomain().getDomainId()));
        assertEquals(course.getCourseCategory(), categories.findByCategoryName(CourseCategoryName.EXTERNAL).orElseThrow());
        assertEquals(course.getCourseDomain(), domains.findByDomainCode("TECH").orElseThrow());
        assertEquals(List.of(batch, later), batches.findByCourse_CourseIdAndBatchStatusOrderByStartDateAscStartTimeAsc(course.getCourseId(), CourseBatchStatus.OPEN));
    }

    @Test
    void applicationQueriesUseApplicantOwnershipAndManagerRatherThanReviewer() {
        CourseApplication pending = application(staff);
        CourseApplication other = application(outsider);
        assertNull(pending.getReviewedBy());
        assertEquals(List.of(pending), applications.findByTrainingBalance_EmployeeIdOrderBySubmittedAtDesc(staff.getEmployeeId()));
        assertEquals(List.of(pending), applications.findForManager(manager.getEmployeeId(), List.of(ApplicationStatus.APPLIED, ApplicationStatus.UPDATED)));
        pending.approve(manager, "Relevant to work");
        assertTrue(applications.findForManager(manager.getEmployeeId(), List.of(ApplicationStatus.APPLIED, ApplicationStatus.UPDATED)).isEmpty());
        assertEquals(List.of(pending), applications.findForManager(manager.getEmployeeId(), List.of(ApplicationStatus.APPROVED)));
        assertEquals(List.of(other), applications.findByTrainingBalance_EmployeeIdOrderBySubmittedAtDesc(outsider.getEmployeeId()));
    }

    @Test
    void claimAndAttachmentQueriesKeepDifferentEmployeesRecordsSeparate() {
        CourseApplication ownApplication = application(staff);
        ownApplication.approve(manager, "Relevant training");
        ownApplication.complete("Completed training", 4);
        CourseFeeClaim own = persist(new CourseFeeClaim(new BigDecimal("50"), ownApplication));
        CourseApplication otherApplication = application(outsider);
        CourseFeeClaim other = persist(new CourseFeeClaim(new BigDecimal("50"), otherApplication));
        ClaimAttachment receipt = persist(new ClaimAttachment(AttachmentType.RECEIPT, "own.pdf", "own/receipt", "application/pdf", own));
        persist(new ClaimAttachment(AttachmentType.RECEIPT, "other.pdf", "other/receipt", "application/pdf", other));
        assertEquals(own, claims.findByCourseApplication_ApplicationId(ownApplication.getApplicationId()).orElseThrow());
        assertTrue(claims.existsByCourseApplication_ApplicationId(ownApplication.getApplicationId()));
        assertFalse(claims.existsByCourseApplication_ApplicationId(-1L));
        assertEquals(List.of(own), claims.findForEmployee(staff.getEmployeeId()));
        assertEquals(List.of(own), claims.findForManager(manager.getEmployeeId(), ClaimStatus.SUBMITTED));
        assertEquals(List.of(receipt), attachments.findByCourseFeeClaim_ClaimIdOrderByUploadedAtAsc(own.getClaimId()));
        own.approve(manager, "Receipt checked");
        assertTrue(claims.findForManager(manager.getEmployeeId(), ClaimStatus.SUBMITTED).isEmpty());
    }

    @Test
    void holidayCandidatesIncludeEarlierSpanningHolidayAndEndBoundary() {
        PublicHoliday spanning = persist(new PublicHoliday("Spanning", LocalDate.of(2029, 12, 31), 3));
        PublicHoliday boundary = persist(new PublicHoliday("Boundary", LocalDate.of(2030, 1, 3), 1));
        persist(new PublicHoliday("Later", LocalDate.of(2030, 1, 4), 1));
        assertEquals(List.of(spanning, boundary), holidays.findByHolidayStartDateLessThanEqualOrderByHolidayStartDateAsc(LocalDate.of(2030, 1, 3)));
    }

    private Employee employee(String name, Employee reportingManager) {
        return persist(new Employee(name, "test-hash", name, name + "@example.com", "Developer", reportingManager, designation));
    }

    private CourseApplication application(Employee employee) {
        EmployeeTrainingBalance balance = persist(new EmployeeTrainingBalance(employee, new BigDecimal("2000"), new BigDecimal("10"), designation));
        return persist(new CourseApplication("Learn relevant skills", null, balance, batch));
    }

    private <T> T persist(T entity) {
        em.persist(entity);
        return entity;
    }
}
