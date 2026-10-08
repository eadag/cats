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
        course = persist(new Course("Java Development", category, domain, provider));
        batch = persist(new CourseBatch(course, CourseBatchStatus.OPEN, LocalDate.of(2030, 1, 7),
                BigDecimal.ONE, new BigDecimal("100"), LocalTime.of(9, 0), 20));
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
        Course inactive = persist(new Course("Java Archived", course.getCourseCategory(), course.getCourseDomain(), course.getTrainingProvider()));
        inactive.deactivate();
        CourseBatch later = persist(new CourseBatch(course, CourseBatchStatus.OPEN, batch.getStartDate(),
                BigDecimal.ONE, new BigDecimal("100"), LocalTime.of(14, 0), 20));
        persist(new CourseBatch(course, CourseBatchStatus.CLOSED, batch.getStartDate(),
                BigDecimal.ONE, new BigDecimal("100"), LocalTime.of(8, 0), 20));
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
        ownApplication.complete("Completed training");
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
