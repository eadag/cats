package sg.edu.nus.iss.cats.controller;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.not;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.nio.file.*;
import java.time.*;
import java.util.List;
import com.jayway.jsonpath.JsonPath;
import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import jakarta.servlet.MultipartConfigElement;
import org.junit.jupiter.api.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Primary;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.transaction.*;
import org.springframework.transaction.support.*;
import sg.edu.nus.iss.cats.entity.*;
import sg.edu.nus.iss.cats.support.BusinessNumber;
import sg.edu.nus.iss.cats.enums.*;
import sg.edu.nus.iss.cats.repository.EmployeeRepository;
import sg.edu.nus.iss.cats.service.*;
import sg.edu.nus.iss.cats.service.security.CurrentEmployeeProvider;
import sg.edu.nus.iss.cats.service.support.TrainingTime;

// 不使用测试级事务，使 DTO 转换发生在真实 Service 事务结束之后。
// Avoid a test-wide transaction so DTO mapping occurs after real service transactions finish.
@SpringBootTest(properties = {
    "spring.datasource.url=jdbc:h2:mem:web-tests;MODE=MySQL;DATABASE_TO_LOWER=TRUE;DB_CLOSE_DELAY=-1",
    "cats.storage.location=${java.io.tmpdir}/cats-web-test-attachments",
    "cats.storage.max-file-bytes=1024"
})
@ActiveProfiles("test")
@AutoConfigureMockMvc
@Import(WebLayerIntegrationTests.TestDependencies.class)
class WebLayerIntegrationTests {
    @TestConfiguration
    static class TestDependencies {
        // 测试身份仅在此测试上下文中注入，不在生产代码增加身份请求头。
        // Supply identity only in this test context, never through production request headers.
        @Bean @Primary
        TestIdentity testIdentity() { return new TestIdentity(); }

        // 固定业务时间，使课程申请和结业流程可重复验证。
        // Fix business time for repeatable application and completion tests.
        @Bean @Primary
        TestTime testTime() { return new TestTime(); }
    }

    static class TestIdentity implements CurrentEmployeeProvider {
        private final ThreadLocal<Long> employee = new ThreadLocal<>();

        // 没有测试身份时拒绝访问，模拟未接入认证的行为。
        // Reject access without a test identity, matching the unconfigured authentication boundary.
        @Override
        public Long getCurrentEmployeeId() {
            if (employee.get() == null) throw new SecurityException("No test identity");
            return employee.get();
        }

        // 为当前测试线程切换员工身份。
        // Switch the employee identity for the current test thread.
        void use(Long employeeId) { use(employeeId, LoginMode.STAFF); }

        private final ThreadLocal<LoginMode> mode = new ThreadLocal<>();

        // 返回本次测试调用明确选择的入口。
        // Return the entrance explicitly selected for this test call.
        @Override public LoginMode getCurrentLoginMode() { return mode.get(); }

        // 显式设置员工和入口；此测试替身不改变生产会话逻辑。
        // Set employee and entrance explicitly without changing production session behavior.
        void use(Long employeeId, LoginMode loginMode) { employee.set(employeeId); mode.set(loginMode); }
    }

    static class TestTime extends TrainingTime {
        private LocalDate date = LocalDate.of(2030, 1, 3);

        // 返回测试日期。
        // Return the test date.
        @Override
        public LocalDate today() { return date; }

        // 返回测试日期上午十点。
        // Return ten in the morning on the test date.
        @Override
        public LocalDateTime now() { return date.atTime(10, 0); }

        // 推进测试业务日期。
        // Advance the business date used by the test.
        void use(LocalDate date) { this.date = date; }
    }

    @Autowired MockMvc mvc;
    @Autowired TestIdentity identity;
    @Autowired TestTime time;
    @Autowired PlatformTransactionManager transactions;
    @Autowired EmployeeRepository employees;
    @Autowired PasswordEncoder passwordEncoder;
    @Autowired CourseService courses;
    @Autowired CourseBatchService batches;
    @Autowired EmployeeTrainingBalanceService balances;
    @Autowired CourseApplicationService applications;
    @Autowired MultipartConfigElement multipartConfiguration;
    @PersistenceContext EntityManager em;
    Long adminId, staffId, outsiderId, designationId, categoryId, domainId, providerId;

    // 为每个测试提交独立基础数据，包含管理员、直属员工和无关员工。
    // Commit independent fixtures for an admin, direct report and unrelated employee before each test.
    @BeforeEach
    void setup() throws Exception {
        time.use(LocalDate.of(2030, 1, 3));
        new TransactionTemplate(transactions).execute(new TransactionCallback<Void>() {
            // 清理关联记录后重建测试所需的角色、员工和课程参考数据。
            // Clear related records and rebuild roles, employees and course reference data.
            @Override
            public Void doInTransaction(TransactionStatus status) {
                for (String name : List.of("ClaimAttachment", "CourseFeeClaim", "CourseApplication", "CourseBatch", "Course", "EmployeeTrainingBalance")) {
                    em.createQuery("delete from " + name).executeUpdate();
                }
                em.createNativeQuery("delete from employee_role").executeUpdate();
                em.createNativeQuery("update employee set reporting_manager_id = null").executeUpdate();
                for (String name : List.of("Employee", "Role", "Designation", "CourseCategory", "CourseDomain", "TrainingProvider", "PublicHoliday")) {
                    em.createQuery("delete from " + name).executeUpdate();
                }
                Designation designation = new Designation("Professional", new BigDecimal("1000"), new BigDecimal("10"));
                em.persist(designation); designationId = designation.getDesignationId();
                Role admin = new Role("admin", "Admin"), manager = new Role("manager", "Manager"), staff = new Role("staff", "Staff");
                em.persist(admin); em.persist(manager); em.persist(staff);
                Employee boss = new Employee("admin", "fixture-hash", "Admin", "admin@example.com", "Manager", null, designation);
                boss.addRole(admin); boss.addRole(manager); em.persist(boss); adminId = boss.getEmployeeId();
                Employee worker = new Employee("staff", "fixture-hash", "Staff", "staff@example.com", "Developer", boss, designation);
                worker.addRole(staff); em.persist(worker); staffId = worker.getEmployeeId();
                Employee outsider = new Employee("outsider", "fixture-hash", "Outsider", "outsider@example.com", "Developer", null, designation);
                outsider.addRole(staff); em.persist(outsider); outsiderId = outsider.getEmployeeId();
                CourseCategory category = new CourseCategory(CourseCategoryName.EXTERNAL, "EXT");
                em.persist(category); categoryId = category.getCategoryId();
                CourseDomain domain = new CourseDomain("TECH", CourseDomainName.TECHNOLOGY, true);
                em.persist(domain); domainId = domain.getDomainId();
                TrainingProvider provider = new TrainingProvider("Provider", "provider@example.com", "12345678", "https://example.com");
                em.persist(provider); providerId = provider.getProviderId();
                return null;
            }
        });
        Path root = Path.of(System.getProperty("java.io.tmpdir"), "cats-web-test-attachments");
        if (Files.exists(root)) {
            try (DirectoryStream<Path> files = Files.newDirectoryStream(root)) {
                for (Path file : files) Files.delete(file);
            }
        }
        identity.use(adminId, LoginMode.ADMIN);
    }

    // 员工详情和列表应在事务外正常序列化角色，同时隐藏密码。
    // Employee detail and list responses must serialize roles outside transactions and hide passwords.
    @Test
    void employeeResponsesLoadRolesWithoutLeakingHashes() throws Exception {
        mvc.perform(get("/api/employees/me"))
            .andExpect(status().isOk()).andExpect(jsonPath("$.employeeId").value(adminId.intValue()))
            .andExpect(jsonPath("$.employeeNumber").value(BusinessNumber.employee(adminId)))
            .andExpect(jsonPath("$.roles.length()").value(2))
            .andExpect(content().string(not(containsString("password"))));
        mvc.perform(get("/api/employees")).andExpect(status().isOk()).andExpect(jsonPath("$.length()").value(3));
        identity.use(adminId, LoginMode.STAFF);
        mvc.perform(get("/api/employees/my-team")).andExpect(status().isOk()).andExpect(jsonPath("$[0].roles[0].roleId").value("staff"));
        identity.use(adminId, LoginMode.ADMIN);
        mvc.perform(put("/api/employees/{id}", staffId).contentType(MediaType.APPLICATION_JSON)
            .content("{\"fullName\":\"Updated\",\"email\":\"updated@example.com\",\"jobTitle\":\"Developer\",\"designationId\":" + designationId + "}"))
            .andExpect(status().isOk()).andExpect(jsonPath("$.roles[0].roleId").value("staff"));
    }

    // 新增员工使用 BCrypt，返回值及请求对象调试文本不包含密码。
    // Employee creation uses BCrypt and neither its response nor request diagnostic text contains the password.
    @Test
    void employeeCreationHashesPasswordAndReturnsLocation() throws Exception {
        String json = "{\"username\":\"new-staff\",\"password\":\"CoursePassword!\",\"fullName\":\"New Staff\",\"email\":\"new@example.com\",\"jobTitle\":\"Developer\",\"designationId\":" + designationId + ",\"reportingManagerId\":" + adminId + ",\"roleIds\":[\"staff\"]}";
        mvc.perform(post("/api/employees").contentType(MediaType.APPLICATION_JSON).content(json))
            .andExpect(status().isCreated()).andExpect(header().string("Location", containsString("/api/employees/")))
            .andExpect(jsonPath("$.roles[0].roleId").value("staff"))
            .andExpect(content().string(not(containsString("Password"))));
        Employee employee = employees.findByUsername("new-staff").orElseThrow();
        assertTrue(passwordEncoder.matches("CoursePassword!", employee.getPasswordHash()));
        assertNotEquals("CoursePassword!", employee.getPasswordHash());
        assertFalse(new sg.edu.nus.iss.cats.dto.request.CreateEmployeeRequest("u", "secret", "n", "e", "j", 1L, null, java.util.Set.of("staff")).toString().contains("secret"));
    }

    // 必填校验返回 400；UTF-8 多字节密码也受到 BCrypt 字节上限保护。
    // Required fields return 400 and multibyte passwords respect BCrypt's byte limit.
    @Test
    void invalidEmployeeInputDoesNotPersistOrEchoPassword() throws Exception {
        mvc.perform(post("/api/employees").contentType(MediaType.APPLICATION_JSON)
            .content("{\"password\":\"never-echo-this\"}"))
            .andExpect(status().isBadRequest()).andExpect(jsonPath("$.fieldErrors.username").exists())
            .andExpect(content().string(not(containsString("never-echo-this"))));
        String json = "{\"username\":\"bad-password\",\"password\":\"" + "密".repeat(25) + "\",\"fullName\":\"Staff\",\"email\":\"x@example.com\",\"jobTitle\":\"Developer\",\"designationId\":" + designationId + ",\"roleIds\":[\"staff\"]}";
        mvc.perform(post("/api/employees").contentType(MediaType.APPLICATION_JSON).content(json))
            .andExpect(status().isBadRequest()).andExpect(jsonPath("$.message").value("Password must not exceed 72 UTF-8 bytes"));
        assertEquals(3, employees.count());
    }

    // 员工不能维护系统，也不能读取无关人员；前端请求头不能代替可信身份。
    // Staff cannot maintain the system or read unrelated profiles, and request headers cannot supply trusted identity.
    @Test
    void permissionsAreEnforcedByServices() throws Exception {
        identity.use(staffId);
        mvc.perform(get("/api/roles")).andExpect(status().isForbidden());
        mvc.perform(get("/api/employees/{id}", outsiderId)).andExpect(status().isForbidden());
        mvc.perform(post("/api/training-providers/{id}/deactivate", providerId)).andExpect(status().isForbidden());
        identity.use(null);
        mvc.perform(get("/api/employees/me").header("X-Employee-Id", adminId).header("X-Role", "ADMIN"))
            .andExpect(status().isForbidden());
    }

    // 验证课程、批次、参考数据和余额 DTO 的关联 ID 可在事务外读取。
    // Verify related IDs in catalogue, batch, reference and balance DTOs remain readable after transactions.
    @Test
    void referenceAndCatalogueEndpointsReturnDtoData() throws Exception {
        CourseBatch batch = newBatch();
        mvc.perform(get("/api/roles")).andExpect(status().isOk());
        mvc.perform(get("/api/designations")).andExpect(status().isOk());
        mvc.perform(get("/api/course-categories")).andExpect(status().isOk()).andExpect(jsonPath("$[0].categoryName").value("EXTERNAL"));
        mvc.perform(get("/api/course-domains")).andExpect(status().isOk());
        mvc.perform(get("/api/training-providers")).andExpect(status().isOk());
        mvc.perform(get("/api/public-holidays").param("start", "2030-01-01").param("end", "2030-01-31"))
            .andExpect(status().isOk());
        mvc.perform(get("/api/courses")).andExpect(status().isOk()).andExpect(jsonPath("$[0].categoryId").value(categoryId.intValue()))
            .andExpect(jsonPath("$[0].courseCode").value(BusinessNumber.course(batch.getCourse().getCourseId())));
        mvc.perform(get("/api/courses/{id}/batches", batch.getCourse().getCourseId())).andExpect(status().isOk());
        mvc.perform(get("/api/course-batches/{id}", batch.getBatchId())).andExpect(status().isOk()).andExpect(jsonPath("$.batchStatus").value("OPEN"));
        mvc.perform(post("/api/training-balances/{id}", staffId)).andExpect(status().isCreated());
        identity.use(staffId);
        mvc.perform(get("/api/training-balances/me")).andExpect(status().isOk()).andExpect(jsonPath("$.remainingBalance").value(1000));
    }

    // 列表返回扣除周末和公共假期后的培训天数，同时保留日历跨度。
    // Return training days excluding weekends and public holidays while retaining calendar duration.
    @Test
    void batchResponsesIncludeCalculatedTrainingDays() throws Exception {
        new TransactionTemplate(transactions).execute(new TransactionCallback<Void>() {
            @Override
            public Void doInTransaction(TransactionStatus status) {
                em.persist(new PublicHoliday("Test holiday", LocalDate.of(2030, 1, 7), 1));
                return null;
            }
        });
        Course course = courses.createCourse("Calendar course", categoryId, domainId, providerId, new BigDecimal("100"), new BigDecimal("5"));
        CourseBatch batch = batches.createBatch(course.getCourseId(), LocalDate.of(2030, 1, 4), LocalTime.of(9, 0), 20);
        identity.use(staffId);
        mvc.perform(get("/api/courses/{id}/batches", course.getCourseId()))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$[0].enrolledCount").value(0))
            .andExpect(jsonPath("$[0].duration").value(5))
            .andExpect(jsonPath("$[0].trainingDays").value(2));
        mvc.perform(get("/api/course-batches/{id}", batch.getBatchId()))
            .andExpect(status().isOk()).andExpect(jsonPath("$.trainingDays").value(2));
    }

    // 本人详情包含经理及实际余额，不泄露密码，也不受伪造员工 ID 影响。
    // Personal details include manager and actual balance, without passwords or client-selected employee access.
    @Test
    void personalDetailsIncludeEntitlementManagerAndBalance() throws Exception {
        CourseBatch batch = newBatch();
        balances.initializeBalance(staffId);
        identity.use(staffId);
        applications.submitApplication(batch.getBatchId(), "Learn", null);
        mvc.perform(get("/api/employees/me/details").param("employeeId", outsiderId.toString()))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.username").value("staff"))
            .andExpect(jsonPath("$.reportingManagerName").value("Admin"))
            .andExpect(jsonPath("$.designationName").value("Professional"))
            .andExpect(jsonPath("$.annualBudget").value(1000))
            .andExpect(jsonPath("$.annualTrainingDays").value(10))
            .andExpect(jsonPath("$.allowance.remainingBudget").value(500))
            .andExpect(jsonPath("$.allowance.remainingDays").value(9))
            .andExpect(jsonPath("$.allowance.totalBudget").value(1000))
            .andExpect(content().string(not(containsString("fixture-hash"))));
        // 改变当前职位后，余额环形图继续使用余额关联的旧标准。
        // After a designation change, balance rings retain their allocated entitlement basis.
        new TransactionTemplate(transactions).execute(new TransactionCallback<Void>() {
            @Override public Void doInTransaction(TransactionStatus status) {
                Designation changed = new Designation("Senior", new BigDecimal("2000"), new BigDecimal("15"));
                em.persist(changed);
                em.find(Employee.class, staffId).setDesignation(changed);
                return null;
            }
        });
        mvc.perform(get("/api/employees/me/details"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.annualBudget").value(2000))
            .andExpect(jsonPath("$.allowance.totalBudget").value(1000))
            .andExpect(jsonPath("$.allowance.designationName").value("Professional"));
    }

    // 两种入口均只读取本人，缺少经理或余额时返回 null，匿名访问被拒绝。
    // Both entrances read only the owner, return null for missing assignments and reject unauthenticated access.
    @Test
    void personalDetailsSupportAdminAndMissingAssignments() throws Exception {
        for (LoginMode mode : List.of(LoginMode.ADMIN, LoginMode.STAFF)) {
            identity.use(adminId, mode);
            mvc.perform(get("/api/employees/me/details"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.username").value("admin"))
                .andExpect(jsonPath("$.reportingManagerName").doesNotExist())
                .andExpect(jsonPath("$.allowance").doesNotExist());
        }
        identity.use(null, LoginMode.STAFF);
        mvc.perform(get("/api/employees/me/details")).andExpect(status().is4xxClientError());
    }

    // 首页仅返回本人数据；匿名和 Admin 入口不能借此读取个人培训资料。
    // Home returns only the owner's data; anonymous and Admin sessions cannot access the Staff dashboard.
    @Test
    void staffDashboardReturnsOwnDataAndPreservesHistoricalCourses() throws Exception {
        CourseBatch batch = newBatch();
        balances.initializeBalance(staffId);
        identity.use(staffId);
        applications.submitApplication(batch.getBatchId(), "Learn", null);
        new TransactionTemplate(transactions).execute(new TransactionCallback<Void>() {
            // 模拟课程停用，验证本人历史数据仍能展示。
            // Simulate an inactive course to verify the owner's history remains visible.
            @Override
            public Void doInTransaction(TransactionStatus status) {
                em.find(Course.class, batch.getCourse().getCourseId()).deactivate();
                return null;
            }
        });
        mvc.perform(get("/api/staff/dashboard"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.fullName").value("Staff"))
            .andExpect(jsonPath("$.allowance.remainingBudget").value(500))
            .andExpect(jsonPath("$.allowance.totalBudget").value(1000))
            .andExpect(jsonPath("$.applications.length()").value(1))
            .andExpect(jsonPath("$.applications[0].courseName").value("Java"))
            .andExpect(jsonPath("$.applications[0].startDate").value("2030-01-07"))
            .andExpect(content().string(not(containsString("fixture-hash"))));
        mvc.perform(get("/api/course-applications/me/records"))
            .andExpect(status().isOk()).andExpect(jsonPath("$.records.length()").value(1))
            .andExpect(jsonPath("$.records[0].courseName").value("Java"))
            .andExpect(jsonPath("$.records[0].courseId").value(batch.getCourse().getCourseId().intValue()))
            .andExpect(jsonPath("$.records[0].courseCode").value(BusinessNumber.course(batch.getCourse().getCourseId())))
            .andExpect(jsonPath("$.records[0].categoryName").value("EXTERNAL"))
            .andExpect(jsonPath("$.records[0].trainingDays").value(1))
            .andExpect(jsonPath("$.records[0].batchSize").value(20))
            .andExpect(jsonPath("$.records[0].enrolledCount").value(1))
            .andExpect(jsonPath("$.records[0].courseFee").value(500));
        identity.use(outsiderId);
        mvc.perform(get("/api/course-applications/me/records").param("employeeId", staffId.toString()))
            .andExpect(status().isOk()).andExpect(jsonPath("$.records.length()").value(0));
        mvc.perform(get("/api/staff/dashboard").param("employeeId", staffId.toString()))
            .andExpect(status().isOk()).andExpect(jsonPath("$.applications.length()").value(0))
            .andExpect(jsonPath("$.allowance").isEmpty());
        identity.use(adminId, LoginMode.ADMIN);
        mvc.perform(get("/api/staff/dashboard")).andExpect(status().isForbidden());
        mvc.perform(get("/api/course-applications/me/records")).andExpect(status().isForbidden());
        identity.use(null);
        mvc.perform(get("/api/staff/dashboard")).andExpect(status().isForbidden());
        mvc.perform(get("/api/course-applications/me/records")).andExpect(status().isForbidden());
    }

    // 列表操作权限与写接口保持一致：已批准不能编辑，开课后不能撤回。
    // Keep listing actions consistent with mutations: approved requests cannot be edited or withdrawn after the start.
    @Test
    void personalApplicationActionsRespectStatusAndStartTime() throws Exception {
        CourseBatch batch = newBatch();
        balances.initializeBalance(staffId);
        identity.use(staffId);
        CourseApplication application = applications.submitApplication(batch.getBatchId(), "Learn", null);
        mvc.perform(get("/api/course-applications/me/records"))
            .andExpect(status().isOk()).andExpect(jsonPath("$.records[0].canEdit").value(true))
            .andExpect(jsonPath("$.records[0].canWithdraw").value(true))
            .andExpect(jsonPath("$.records[0].version").value(application.getVersion()));
        identity.use(adminId, LoginMode.STAFF);
        application = applications.approveApplication(application.getApplicationId(), "Relevant", application.getVersion());
        identity.use(staffId);
        mvc.perform(get("/api/course-applications/me/records"))
            .andExpect(status().isOk()).andExpect(jsonPath("$.records[0].canEdit").value(false))
            .andExpect(jsonPath("$.records[0].canWithdraw").value(true));
        mvc.perform(put("/api/course-applications/{id}", application.getApplicationId()).contentType(MediaType.APPLICATION_JSON)
            .content("{\"justification\":\"Changed\",\"expectedVersion\":" + application.getVersion() + "}"))
            .andExpect(status().isConflict());
        time.use(batch.getStartDate());
        mvc.perform(get("/api/course-applications/me/records"))
            .andExpect(status().isOk()).andExpect(jsonPath("$.records[0].canEdit").value(false))
            .andExpect(jsonPath("$.records[0].canWithdraw").value(false));
    }

    // 完成入口与列表资格一致：课程最后一天不能完成，次日必须填写反馈并校验本人及版本。
    // Completion matches listing eligibility: unavailable on the final date, then requires feedback, ownership and the current version.
    @Test
    void completingAnEndedCourseRequiresFeedbackAndMovesItToHistory() throws Exception {
        CourseBatch batch = newBatch(); balances.initializeBalance(staffId); identity.use(staffId);
        new TransactionTemplate(transactions).execute(new TransactionCallback<Void>() {
            // 用已知等级验证完成接口与累计接口的真实持久化流程。
            // Use a known level to verify persistence from completion through the total endpoint.
            @Override public Void doInTransaction(TransactionStatus status) {
                em.find(Course.class, batch.getCourse().getCourseId()).updatePresentation("Learn", CourseDifficulty.INTERMEDIATE);
                return null;
            }
        });
        CourseApplication application = applications.submitApplication(batch.getBatchId(), "Learn", null);
        mvc.perform(get("/api/course-applications/me/records")).andExpect(status().isOk())
            .andExpect(jsonPath("$.records[0].canComplete").value(false));
        identity.use(adminId, LoginMode.STAFF);
        application = applications.approveApplication(application.getApplicationId(), "Relevant", application.getVersion());
        identity.use(staffId); time.use(batch.getStartDate());
        String feedback = """
            {"experienceComments":"  Useful skills for my work  ","satisfactionRating":4,"expectedVersion":%d}
            """.formatted(application.getVersion());
        mvc.perform(get("/api/course-applications/me/records")).andExpect(status().isOk())
            .andExpect(jsonPath("$.records[0].canComplete").value(false));
        mvc.perform(post("/api/course-applications/{id}/complete", application.getApplicationId()).contentType(MediaType.APPLICATION_JSON).content(feedback))
            .andExpect(status().isConflict());
        time.use(batch.getStartDate().plusDays(1));
        mvc.perform(get("/api/course-applications/me/records")).andExpect(status().isOk())
            .andExpect(jsonPath("$.records[0].canComplete").value(true))
            .andExpect(jsonPath("$.records[0].status").value("APPROVED"));
        mvc.perform(post("/api/course-applications/{id}/complete", application.getApplicationId()).contentType(MediaType.APPLICATION_JSON)
            .content("""
                {"experienceComments":"   ","satisfactionRating":4,"expectedVersion":%d}
                """.formatted(application.getVersion())))
            .andExpect(status().isBadRequest());
        // 评分必填且只能是 1–5，非法请求不能提前完成课程。
        // Ratings are required and limited to 1–5; invalid input must not complete training.
        for (String score : new String[] {"null", "0", "6", "3.5"}) {
            mvc.perform(post("/api/course-applications/{id}/complete", application.getApplicationId())
                .contentType(MediaType.APPLICATION_JSON).content("{\"experienceComments\":\"Useful\",\"satisfactionRating\":" + score + ",\"expectedVersion\":" + application.getVersion() + "}"))
                .andExpect(status().isBadRequest());
        }
        identity.use(outsiderId);
        mvc.perform(post("/api/course-applications/{id}/complete", application.getApplicationId()).contentType(MediaType.APPLICATION_JSON).content(feedback))
            .andExpect(status().isForbidden());
        mvc.perform(get("/api/course-applications/me/earned-lightning")).andExpect(jsonPath("$.total").value(0));
        identity.use(staffId);
        mvc.perform(get("/api/course-applications/me/earned-lightning")).andExpect(jsonPath("$.total").value(0));
        mvc.perform(post("/api/course-applications/{id}/complete", application.getApplicationId()).contentType(MediaType.APPLICATION_JSON).content(feedback))
            .andExpect(status().isOk()).andExpect(jsonPath("$.applicationStatus").value("COMPLETED"))
            .andExpect(jsonPath("$.experienceComments").value("Useful skills for my work"))
            .andExpect(jsonPath("$.satisfactionRating").value(4));
        mvc.perform(get("/api/course-applications/me/earned-lightning")).andExpect(status().isOk()).andExpect(jsonPath("$.total").value(2));
        mvc.perform(get("/api/course-ratings")).andExpect(status().isOk())
            .andExpect(jsonPath("$[0].averageRating").value(4.0)).andExpect(jsonPath("$[0].ratingCount").value(1));
        mvc.perform(get("/api/course-applications/me/records")).andExpect(status().isOk())
            .andExpect(jsonPath("$.records[0].canComplete").value(false))
            .andExpect(jsonPath("$.records[0].status").value("COMPLETED"));
        mvc.perform(post("/api/course-applications/{id}/complete", application.getApplicationId()).contentType(MediaType.APPLICATION_JSON).content(feedback))
            .andExpect(status().isConflict());
        mvc.perform(get("/api/course-applications/me/earned-lightning")).andExpect(jsonPath("$.total").value(2));
        identity.use(outsiderId);
        mvc.perform(get("/api/course-applications/me/earned-lightning")).andExpect(jsonPath("$.total").value(0));
    }

    // 校验路径、日期参数、枚举、JSON 格式，以及框架的 404、405、415 状态。
    // Check path, date, enum and JSON validation as well as framework 404, 405 and 415 statuses.
    @Test
    void protocolErrorsHaveConsistentSafeResponses() throws Exception {
        mvc.perform(get("/api/courses/0")).andExpect(status().isBadRequest()).andExpect(jsonPath("$.fieldErrors.courseId").exists());
        mvc.perform(get("/api/courses/999999")).andExpect(status().isNotFound()).andExpect(jsonPath("$.status").value(404));
        mvc.perform(get("/api/no-such-endpoint")).andExpect(status().isNotFound());
        mvc.perform(delete("/api/roles")).andExpect(status().isMethodNotAllowed()).andExpect(header().exists("Allow"));
        mvc.perform(post("/api/designations").contentType(MediaType.TEXT_PLAIN).content("bad"))
            .andExpect(status().isUnsupportedMediaType()).andExpect(jsonPath("$.status").value(415));
        mvc.perform(post("/api/employees").contentType(MediaType.APPLICATION_JSON).content("{\"password\":\"secret-broken-json"))
            .andExpect(status().isBadRequest()).andExpect(content().string(not(containsString("secret-broken-json"))));
        mvc.perform(get("/api/public-holidays").param("start", "not-a-date").param("end", "2030-01-31"))
            .andExpect(status().isBadRequest());
        mvc.perform(get("/api/course-applications/team").param("status", "INVALID"))
            .andExpect(status().isBadRequest());
    }

    // 从 HTTP 提交、修改、审批到取消，检查版本冲突和额度只返还一次。
    // Exercise HTTP submission, editing, approval and cancellation with version conflicts and one-time refunds.
    @Test
    void applicationLifecycleChecksVersionAndRestoresReservation() throws Exception {
        CourseBatch batch = newBatch();
        balances.initializeBalance(staffId); identity.use(staffId);
        MvcResult created = mvc.perform(post("/api/course-applications").contentType(MediaType.APPLICATION_JSON)
            .content("{\"batchId\":" + batch.getBatchId() + ",\"justification\":\"Learn Java\"}"))
            .andExpect(status().isCreated()).andExpect(jsonPath("$.employeeId").value(staffId.intValue())).andReturn();
        long id = number(created, "$.applicationId");
        long version = number(created, "$.version");
        MvcResult updated = mvc.perform(put("/api/course-applications/{id}", id).contentType(MediaType.APPLICATION_JSON)
            .content("{\"justification\":\"Learn advanced Java\",\"expectedVersion\":" + version + "}"))
            .andExpect(status().isOk()).andExpect(jsonPath("$.applicationStatus").value("UPDATED")).andReturn();
        mvc.perform(post("/api/course-applications/{id}/cancel", id).contentType(MediaType.APPLICATION_JSON)
            .content("{\"expectedVersion\":" + version + "}"))
            .andExpect(status().isConflict());
        identity.use(adminId, LoginMode.STAFF);
        mvc.perform(get("/api/course-applications/team")).andExpect(status().isOk());
        MvcResult approved = mvc.perform(post("/api/course-applications/{id}/approve", id).contentType(MediaType.APPLICATION_JSON)
            .content("{\"reviewComment\":\"Relevant\",\"expectedVersion\":" + number(updated, "$.version") + "}"))
            .andExpect(status().isOk()).andExpect(jsonPath("$.reviewedBy").value(adminId.intValue())).andReturn();
        identity.use(staffId);
        MvcResult cancelled = mvc.perform(post("/api/course-applications/{id}/cancel", id).contentType(MediaType.APPLICATION_JSON)
            .content("{\"expectedVersion\":" + number(approved, "$.version") + "}"))
            .andExpect(status().isOk()).andExpect(jsonPath("$.applicationStatus").value("CANCELLED")).andReturn();
        mvc.perform(post("/api/course-applications/{id}/cancel", id).contentType(MediaType.APPLICATION_JSON)
            .content("{\"expectedVersion\":" + number(cancelled, "$.version") + "}"))
            .andExpect(status().isConflict());
        mvc.perform(get("/api/training-balances/me")).andExpect(status().isOk())
            .andExpect(jsonPath("$.remainingBalance").value(1000)).andExpect(jsonPath("$.remainingDays").value(10));
    }

    // 验证交接内容可创建、读回、修改和清空，并保持审批与版本限制。
    // Verify work coverage can be created, retrieved, edited and cleared with status and version protection.
    @Test
    void disseminationIsPersistedEditableAndVisibleToTheReviewer() throws Exception {
        CourseBatch batch = newBatch();
        balances.initializeBalance(staffId);
        identity.use(staffId);
        MvcResult created = mvc.perform(post("/api/course-applications").contentType(MediaType.APPLICATION_JSON)
            .content("{\"batchId\":" + batch.getBatchId() + ",\"justification\":\"Learn Java\",\"dissemination\":\"  Alex will handle urgent tasks.  \"}"))
            .andExpect(status().isCreated())
            .andExpect(jsonPath("$.dissemination").value("Alex will handle urgent tasks.")).andReturn();
        long id = number(created, "$.applicationId");
        mvc.perform(get("/api/course-applications/{id}", id)).andExpect(status().isOk())
            .andExpect(jsonPath("$.dissemination").value("Alex will handle urgent tasks."));
        identity.use(adminId, LoginMode.STAFF);
        mvc.perform(get("/api/course-applications/team")).andExpect(status().isOk())
            .andExpect(jsonPath("$['" + staffId + "'][0].dissemination").value("Alex will handle urgent tasks."));
        identity.use(staffId);
        String maximumText = "x".repeat(1000);
        MvcResult updated = mvc.perform(put("/api/course-applications/{id}", id).contentType(MediaType.APPLICATION_JSON)
            .content("{\"justification\":\"Updated reason\",\"dissemination\":\"" + maximumText + "\",\"expectedVersion\":" + number(created, "$.version") + "}"))
            .andExpect(status().isOk()).andExpect(jsonPath("$.dissemination").value(maximumText)).andReturn();
        mvc.perform(put("/api/course-applications/{id}", id).contentType(MediaType.APPLICATION_JSON)
            .content("{\"justification\":\"Stale reason\",\"dissemination\":null,\"expectedVersion\":" + number(created, "$.version") + "}"))
            .andExpect(status().isConflict());
        mvc.perform(get("/api/course-applications/{id}", id)).andExpect(status().isOk())
            .andExpect(jsonPath("$.dissemination").value(maximumText));
        MvcResult cleared = mvc.perform(put("/api/course-applications/{id}", id).contentType(MediaType.APPLICATION_JSON)
            .content("{\"justification\":\"Updated reason\",\"dissemination\":\"   \",\"expectedVersion\":" + number(updated, "$.version") + "}"))
            .andExpect(status().isOk()).andExpect(jsonPath("$.dissemination").value(org.hamcrest.Matchers.nullValue())).andReturn();
        mvc.perform(get("/api/course-applications/{id}", id)).andExpect(status().isOk())
            .andExpect(jsonPath("$.dissemination").value(org.hamcrest.Matchers.nullValue()));
        identity.use(adminId, LoginMode.STAFF);
        MvcResult approved = mvc.perform(post("/api/course-applications/{id}/approve", id).contentType(MediaType.APPLICATION_JSON)
            .content("{\"reviewComment\":\"Relevant\",\"expectedVersion\":" + number(cleared, "$.version") + "}"))
            .andExpect(status().isOk()).andReturn();
        identity.use(staffId);
        mvc.perform(put("/api/course-applications/{id}", id).contentType(MediaType.APPLICATION_JSON)
            .content("{\"justification\":\"Too late\",\"dissemination\":\"Changed\",\"expectedVersion\":" + number(approved, "$.version") + "}"))
            .andExpect(status().isConflict());
    }

    // 字段省略、null、空字符串和纯空白均允许提交，统一保存为 null。
    // Omitted, null, empty and whitespace-only coverage are accepted and stored as null.
    @org.junit.jupiter.params.ParameterizedTest
    @org.junit.jupiter.params.provider.ValueSource(strings = {"", ",\"dissemination\":null", ",\"dissemination\":\"\"", ",\"dissemination\":\"   \""})
    void disseminationIsOptional(String optionalField) throws Exception {
        CourseBatch batch = newBatch();
        balances.initializeBalance(staffId);
        identity.use(staffId);
        MvcResult created = mvc.perform(post("/api/course-applications").contentType(MediaType.APPLICATION_JSON)
            .content("{\"batchId\":" + batch.getBatchId() + ",\"justification\":\"Learn Java\"" + optionalField + "}"))
            .andExpect(status().isCreated()).andExpect(jsonPath("$.dissemination").value(org.hamcrest.Matchers.nullValue())).andReturn();
        mvc.perform(get("/api/course-applications/{id}", number(created, "$.applicationId")))
            .andExpect(status().isOk()).andExpect(jsonPath("$.dissemination").value(org.hamcrest.Matchers.nullValue()));
    }

    // 超长交接内容不得创建申请或预占额度，修改失败也不得覆盖已有数据。
    // Oversized coverage must not create a reservation or overwrite an existing application's data.
    @Test
    void oversizedDisseminationDoesNotChangeApplicationsOrBalances() throws Exception {
        CourseBatch batch = newBatch();
        balances.initializeBalance(staffId);
        identity.use(staffId);
        String oversized = "x".repeat(1001);
        mvc.perform(post("/api/course-applications").contentType(MediaType.APPLICATION_JSON)
            .content("{\"batchId\":" + batch.getBatchId() + ",\"justification\":\"Learn Java\",\"dissemination\":\"" + oversized + "\"}"))
            .andExpect(status().isBadRequest());
        mvc.perform(get("/api/course-applications/me")).andExpect(status().isOk()).andExpect(jsonPath("$.length()").value(0));
        mvc.perform(get("/api/training-balances/me")).andExpect(status().isOk())
            .andExpect(jsonPath("$.remainingBalance").value(1000)).andExpect(jsonPath("$.remainingDays").value(10));
        CourseApplication application = applications.submitApplication(batch.getBatchId(), "Learn Java", "Original coverage");
        mvc.perform(put("/api/course-applications/{id}", application.getApplicationId()).contentType(MediaType.APPLICATION_JSON)
            .content("{\"justification\":\"Changed reason\",\"dissemination\":\"" + oversized + "\",\"expectedVersion\":" + application.getVersion() + "}"))
            .andExpect(status().isBadRequest());
        mvc.perform(get("/api/course-applications/{id}", application.getApplicationId())).andExpect(status().isOk())
            .andExpect(jsonPath("$.justification").value("Learn Java"))
            .andExpect(jsonPath("$.dissemination").value("Original coverage"))
            .andExpect(jsonPath("$.applicationStatus").value("APPLIED"))
            .andExpect(jsonPath("$.version").value(application.getVersion()));
    }

    // 验证 JSON 与两份文件一起提交、附件授权下载、经理审批及管理员付款返差价。
    // Verify multipart submission, authorized download, manager approval and admin payment with a difference refund.
    @Test
    void claimAndAttachmentEndpointsCompleteTheReimbursementWorkflow() throws Exception {
        CourseApplication application = completedApplication();
        MvcResult result = mvc.perform(multipart("/api/course-fee-claims")
            .file(claimPart(application.getApplicationId(), "400"))
            .file(pdf("receipt", "收据.pdf")).file(pdf("certificate", "certificate.pdf")))
            .andExpect(status().isCreated()).andExpect(jsonPath("$.status").value("SUBMITTED")).andReturn();
        long claimId = number(result, "$.claimId");
        MvcResult files = mvc.perform(get("/api/course-fee-claims/{id}/attachments", claimId))
            .andExpect(status().isOk()).andExpect(jsonPath("$.length()").value(2))
            .andExpect(content().string(not(containsString("storageKey")))).andReturn();
        long attachmentId = number(files, "$[0].attachmentId");
        mvc.perform(get("/api/claim-attachments/{id}/download", attachmentId))
            .andExpect(status().isOk()).andExpect(content().bytes("%PDF-test".getBytes(StandardCharsets.UTF_8)))
            .andExpect(header().string("Content-Disposition", containsString("attachment")))
            .andExpect(header().string("Cache-Control", "no-store")).andExpect(header().string("X-Content-Type-Options", "nosniff"));
        mvc.perform(multipart("/api/course-fee-claims/{id}/attachments", claimId).file(pdf("file", "extra.pdf")).param("type", "RECEIPT"))
            .andExpect(status().isCreated());
        identity.use(outsiderId);
        mvc.perform(get("/api/claim-attachments/{id}/download", attachmentId)).andExpect(status().isForbidden());
        identity.use(adminId, LoginMode.STAFF);
        mvc.perform(get("/api/course-fee-claims/team")).andExpect(status().isOk());
        MvcResult current = mvc.perform(get("/api/course-fee-claims/{id}", claimId)).andExpect(status().isOk()).andReturn();
        mvc.perform(post("/api/course-fee-claims/{id}/approve", claimId).contentType(MediaType.APPLICATION_JSON).content("""
            {"reviewComment":"Verified","expectedVersion":%d}
            """.formatted(number(current, "$.version"))))
            .andExpect(status().isOk()).andExpect(jsonPath("$.status").value("APPROVED"));
        identity.use(adminId, LoginMode.ADMIN);
        mvc.perform(post("/api/course-fee-claims/{id}/reimburse", claimId).contentType(MediaType.APPLICATION_JSON).content("{\"paymentTime\":\"2030-01-08T09:00:00\"}"))
            .andExpect(status().isOk()).andExpect(jsonPath("$.status").value("REIMBURSED"));
        identity.use(staffId);
        mvc.perform(get("/api/training-balances/me")).andExpect(status().isOk()).andExpect(jsonPath("$.remainingBalance").value(600));
    }

    // 缺失文件或无效文件头均不得创建报销；错误格式也适用于 multipart。
    // Missing evidence or invalid headers must not create claims; multipart errors use the same response format.
    @Test
    void invalidMultipartDoesNotCreateClaims() throws Exception {
        CourseApplication application = completedApplication();
        mvc.perform(multipart("/api/course-fee-claims").file(claimPart(application.getApplicationId(), "400")).file(pdf("receipt", "receipt.pdf")))
            .andExpect(status().isBadRequest()).andExpect(jsonPath("$.status").value(400));
        mvc.perform(multipart("/api/course-fee-claims").file(claimPart(application.getApplicationId(), "400"))
            .file(pdf("receipt", "receipt.pdf"))
            .file(new MockMultipartFile("certificate", "fake.pdf", "application/pdf", "not-pdf".getBytes(StandardCharsets.UTF_8))))
            .andExpect(status().isBadRequest());
        mvc.perform(get("/api/course-fee-claims/me")).andExpect(status().isOk()).andExpect(jsonPath("$.length()").value(0));
    }

    // 文件读取器和 Servlet 都使用配置上限，过大文件返回 413。
    // The reader and servlet share the configured limit, and oversized files return 413.
    @Test
    void oversizedFileReturns413() throws Exception {
        assertEquals(1024, multipartConfiguration.getMaxFileSize());
        CourseApplication application = completedApplication();
        mvc.perform(multipart("/api/course-fee-claims").file(claimPart(application.getApplicationId(), "400"))
            .file(new MockMultipartFile("receipt", "large.pdf", "application/pdf", new byte[1025]))
            .file(pdf("certificate", "certificate.pdf")))
            .andExpect(status().isPayloadTooLarge()).andExpect(jsonPath("$.status").value(413));
    }

    // 验证 multipart 编辑、版本冲突、撤回和再次提交的真实 HTTP 契约。
    // Verify the real HTTP contract for multipart editing, version conflicts, withdrawal and resubmission.
    @Test
    void pendingClaimCanBeEditedWithdrawnAndResubmittedOverHttp() throws Exception {
        CourseApplication application = completedApplication();
        MvcResult created = mvc.perform(multipart("/api/course-fee-claims").file(claimPart(application.getApplicationId(), "450"))
            .file(pdf("receipt", "receipt.pdf")).file(pdf("certificate", "certificate.pdf")))
            .andExpect(status().isCreated()).andReturn();
        long id = number(created, "$.claimId"); long version = number(created, "$.version");
        // 业务编号仅供展示，后续编辑和撤回仍传递原数字 ID。
        // Display numbers do not replace the numeric IDs used by subsequent edits and withdrawals.
        assertEquals(BusinessNumber.claim(id), JsonPath.read(created.getResponse().getContentAsString(), "$.claimNumber"));
        assertEquals(BusinessNumber.application(application.getApplicationId()), JsonPath.read(created.getResponse().getContentAsString(), "$.applicationNumber"));
        MockMultipartFile edit = new MockMultipartFile("claim", "", "application/json",
            ("{\"claimAmount\":400,\"expectedVersion\":" + version + "}").getBytes(StandardCharsets.UTF_8));
        identity.use(outsiderId);
        mvc.perform(multipart(org.springframework.http.HttpMethod.PUT, "/api/course-fee-claims/{id}", id).file(edit))
            .andExpect(status().isForbidden());
        identity.use(staffId);
        MvcResult updated = mvc.perform(multipart(org.springframework.http.HttpMethod.PUT, "/api/course-fee-claims/{id}", id)
            .file(edit).file(pdf("receipt", "corrected.pdf")))
            .andExpect(status().isOk()).andExpect(jsonPath("$.claimAmount").value(400)).andExpect(jsonPath("$.status").value("SUBMITTED")).andReturn();
        mvc.perform(multipart(org.springframework.http.HttpMethod.PUT, "/api/course-fee-claims/{id}", id).file(edit)).andExpect(status().isConflict());
        mvc.perform(post("/api/course-fee-claims/{id}/withdraw", id).contentType(MediaType.APPLICATION_JSON)
            .content("{\"expectedVersion\":" + number(updated, "$.version") + "}"))
            .andExpect(status().isOk()).andExpect(jsonPath("$.status").value("WITHDRAWN"));
        mvc.perform(multipart("/api/course-fee-claims").file(claimPart(application.getApplicationId(), "390"))
            .file(pdf("receipt", "new-receipt.pdf")).file(pdf("certificate", "new-certificate.pdf"))).andExpect(status().isCreated());
        mvc.perform(get("/api/course-fee-claims/me")).andExpect(status().isOk()).andExpect(jsonPath("$.length()").value(2));
    }

    // 直属团队详情包含必要字段，课程停用后仍可读取，但不泄露其他团队、本人或密码。
    // Direct-team details remain readable for inactive courses without exposing another team, the manager's own records or passwords.
    @Test
    void teamRecordsAreCompleteScopedAndAvailableForInactiveCourses() throws Exception {
        CourseBatch batch = newBatch();
        balances.initializeBalance(staffId); balances.initializeBalance(outsiderId); balances.initializeBalance(adminId);
        identity.use(staffId);
        CourseApplication ownTeam = applications.submitApplication(batch.getBatchId(), "Learn Java", "Emily covers support");
        identity.use(outsiderId); applications.submitApplication(batch.getBatchId(), "Other team", null);
        identity.use(adminId, LoginMode.STAFF); applications.submitApplication(batch.getBatchId(), "Manager personal training", null);
        new TransactionTemplate(transactions).execute(new TransactionCallback<Void>() {
            // 模拟管理员停用课程，不删除已有申请。
            // Simulate course deactivation without deleting existing applications.
            @Override
            public Void doInTransaction(TransactionStatus status) {
                em.find(Course.class, batch.getCourse().getCourseId()).deactivate();
                return null;
            }
        });
        mvc.perform(get("/api/course-applications/team/records").param("managerId", outsiderId.toString()))
            .andExpect(status().isOk()).andExpect(header().string("Cache-Control", "no-store"))
            .andExpect(jsonPath("$.length()").value(1))
            .andExpect(jsonPath("$[0].applicationId").value(ownTeam.getApplicationId().intValue()))
            .andExpect(jsonPath("$[0].applicationNumber").value(BusinessNumber.application(ownTeam.getApplicationId())))
            .andExpect(jsonPath("$[0].employeeNumber").value(BusinessNumber.employee(staffId)))
            .andExpect(jsonPath("$[0].courseCode").value(BusinessNumber.course(batch.getCourse().getCourseId())))
            .andExpect(jsonPath("$[0].employeeName").value("Staff"))
            .andExpect(jsonPath("$[0].courseName").value("Java"))
            .andExpect(jsonPath("$[0].domainName").value("TECHNOLOGY"))
            .andExpect(jsonPath("$[0].categoryName").value("EXTERNAL"))
            .andExpect(jsonPath("$[0].providerName").value("Provider"))
            .andExpect(jsonPath("$[0].startDate").value("2030-01-07"))
            .andExpect(jsonPath("$[0].endDate").value("2030-01-07"))
            .andExpect(jsonPath("$[0].startTime").value("09:00:00"))
            .andExpect(jsonPath("$[0].trainingDays").value(1))
            .andExpect(jsonPath("$[0].courseFee").value(500))
            .andExpect(jsonPath("$[0].dissemination").value("Emily covers support"))
            .andExpect(jsonPath("$[0].decision").isEmpty())
            .andExpect(jsonPath("$[0].canApprove").value(true))
            .andExpect(content().string(not(containsString("fixture-hash"))))
            .andExpect(content().string(not(containsString("Outsider"))));
        identity.use(staffId); mvc.perform(get("/api/course-applications/team/records")).andExpect(status().isForbidden());
        identity.use(adminId, LoginMode.ADMIN); mvc.perform(get("/api/course-applications/team/records")).andExpect(status().isForbidden());
        identity.use(null); mvc.perform(get("/api/course-applications/team/records")).andExpect(status().isForbidden());
    }

    // 完成和批准后取消均保留 Approved，未经审批的取消或撤回没有审批决定。
    // Completion and post-approval cancellation retain Approved; cancellation or withdrawal before review has no decision.
    @Test
    void teamRecordsPreserveDecisionsWithoutInventingReviews() throws Exception {
        CourseBatch batch = newBatch(); balances.initializeBalance(staffId); identity.use(staffId);
        CourseApplication first = applications.submitApplication(batch.getBatchId(), "Learn", null);
        identity.use(adminId, LoginMode.STAFF);
        first = applications.approveApplication(first.getApplicationId(), "Relevant to project", first.getVersion());
        identity.use(staffId); applications.cancelApplication(first.getApplicationId(), first.getVersion());
        CourseApplication second = applications.submitApplication(batch.getBatchId(), "Learn", null);
        applications.cancelApplication(second.getApplicationId(), second.getVersion());
        CourseApplication third = applications.submitApplication(batch.getBatchId(), "Learn", null);
        applications.withdrawApplication(third.getApplicationId(), third.getVersion());
        identity.use(adminId, LoginMode.STAFF);
        mvc.perform(get("/api/course-applications/team/records"))
            .andExpect(status().isOk()).andExpect(jsonPath("$.length()").value(3))
            .andExpect(jsonPath("$[0].status").value("CANCELLED"))
            .andExpect(jsonPath("$[0].decision").value("APPROVED"))
            .andExpect(jsonPath("$[0].reviewerName").value("Admin"))
            .andExpect(jsonPath("$[0].reviewComment").value("Relevant to project"))
            .andExpect(jsonPath("$[0].canApprove").value(false))
            .andExpect(jsonPath("$[1].decision").isEmpty()).andExpect(jsonPath("$[2].decision").isEmpty());
    }

    // 已完成课程在审批历史中仍展示原批准决定和审批日期。
    // Completed training retains its original approval decision and review date in review history.
    @Test
    void completedTeamTrainingRetainsItsApprovalDecision() throws Exception {
        completedApplication(); identity.use(adminId, LoginMode.STAFF);
        mvc.perform(get("/api/course-applications/team/records"))
            .andExpect(status().isOk()).andExpect(jsonPath("$[0].status").value("COMPLETED"))
            .andExpect(jsonPath("$[0].decision").value("APPROVED"))
            .andExpect(jsonPath("$[0].reviewedAt").isNotEmpty())
            .andExpect(jsonPath("$[0].canApprove").value(false));
    }

    // 读取后员工修改会使旧版本审批失败；已开课待审批记录只能拒绝并返还额度。
    // An employee edit invalidates the displayed review version; started pending training can only be rejected with allowance restored.
    @Test
    void teamReviewUsesDisplayedVersionAndExistingStartRules() throws Exception {
        CourseBatch batch = newBatch(); balances.initializeBalance(staffId); identity.use(staffId);
        CourseApplication application = applications.submitApplication(batch.getBatchId(), "Learn", null);
        Integer oldVersion = application.getVersion();
        application = applications.updateApplication(application.getApplicationId(), "Updated reason", "Coverage updated", oldVersion);
        identity.use(adminId, LoginMode.STAFF);
        mvc.perform(get("/api/course-applications/team/records"))
            .andExpect(status().isOk()).andExpect(jsonPath("$[0].status").value("UPDATED"))
            .andExpect(jsonPath("$[0].justification").value("Updated reason"))
            .andExpect(jsonPath("$[0].version").value(application.getVersion()));
        mvc.perform(post("/api/course-applications/{id}/approve", application.getApplicationId())
            .contentType(MediaType.APPLICATION_JSON).content("""
                {"reviewComment":"Relevant","expectedVersion":%d}
                """.formatted(oldVersion))).andExpect(status().isConflict());
        mvc.perform(post("/api/course-applications/{id}/reject", application.getApplicationId())
            .contentType(MediaType.APPLICATION_JSON).content("""
                {"reviewComment":"   ","expectedVersion":%d}
                """.formatted(application.getVersion()))).andExpect(status().isBadRequest());
        time.use(batch.getStartDate());
        mvc.perform(get("/api/course-applications/team/records"))
            .andExpect(status().isOk()).andExpect(jsonPath("$[0].canApprove").value(false));
        String review = """
            {"reviewComment":"Course already started","expectedVersion":%d}
            """.formatted(application.getVersion());
        mvc.perform(post("/api/course-applications/{id}/approve", application.getApplicationId())
            .contentType(MediaType.APPLICATION_JSON).content(review)).andExpect(status().isConflict());
        mvc.perform(post("/api/course-applications/{id}/reject", application.getApplicationId())
            .contentType(MediaType.APPLICATION_JSON).content(review)).andExpect(status().isOk());
        mvc.perform(get("/api/course-applications/team/records"))
            .andExpect(status().isOk()).andExpect(jsonPath("$[0].decision").value("REJECTED"))
            .andExpect(jsonPath("$[0].reviewComment").value("Course already started"));
        identity.use(staffId);
        mvc.perform(get("/api/training-balances/me"))
            .andExpect(status().isOk()).andExpect(jsonPath("$.remainingBalance").value(1000))
            .andExpect(jsonPath("$.remainingDays").value(10));
    }

    // 金额更新后旧版本不能批准或拒绝；必须重新读取，且普通员工没有审批权限。
    // Amount changes invalidate both approve and reject requests; require a fresh version and deny ordinary staff review.
    @Test
    void claimReviewRejectsMissingAndStaleVersionsAfterAmountChanges() throws Exception {
        CourseApplication application = completedApplication();
        MvcResult created = mvc.perform(multipart("/api/course-fee-claims")
            .file(claimPart(application.getApplicationId(), "400"))
            .file(pdf("receipt", "receipt.pdf")).file(pdf("certificate", "certificate.pdf")))
            .andExpect(status().isCreated()).andReturn();
        long id = number(created, "$.claimId"); long oldVersion = number(created, "$.version");
        MockMultipartFile update = new MockMultipartFile("claim", "", "application/json", """
            {"claimAmount":350,"expectedVersion":%d}
            """.formatted(oldVersion).getBytes(StandardCharsets.UTF_8));
        MvcResult edited = mvc.perform(multipart(org.springframework.http.HttpMethod.PUT, "/api/course-fee-claims/{id}", id).file(update))
            .andExpect(status().isOk()).andReturn();
        String fresh = """
            {"reviewComment":"Evidence checked","expectedVersion":%d}
            """.formatted(number(edited, "$.version"));
        mvc.perform(post("/api/course-fee-claims/{id}/approve", id).contentType(MediaType.APPLICATION_JSON).content(fresh))
            .andExpect(status().isForbidden());
        identity.use(adminId, LoginMode.STAFF);
        mvc.perform(post("/api/course-fee-claims/{id}/approve", id).contentType(MediaType.APPLICATION_JSON).content("""
            {"reviewComment":"Missing version"}
            """)).andExpect(status().isBadRequest());
        for (String action : List.of("approve", "reject")) {
            mvc.perform(post("/api/course-fee-claims/{id}/" + action, id).contentType(MediaType.APPLICATION_JSON).content("""
                {"reviewComment":"Stale decision","expectedVersion":%d}
                """.formatted(oldVersion))).andExpect(status().isConflict());
        }
        mvc.perform(post("/api/course-fee-claims/{id}/reject", id).contentType(MediaType.APPLICATION_JSON).content(fresh))
            .andExpect(status().isOk()).andExpect(jsonPath("$.status").value("REJECTED"))
            .andExpect(jsonPath("$.claimAmount").value(350));
        mvc.perform(post("/api/course-fee-claims/{id}/reject", id).contentType(MediaType.APPLICATION_JSON).content(fresh))
            .andExpect(status().isConflict());
        identity.use(staffId);
        mvc.perform(get("/api/training-balances/me")).andExpect(status().isOk())
            .andExpect(jsonPath("$.remainingBalance").value(500)).andExpect(jsonPath("$.remainingDays").value(9));
    }

    // 单独补充附件同样使经理旧页面过期，批准后只能由管理员登记付款。
    // Adding evidence alone invalidates an old review page; only an admin can register payment after approval.
    @Test
    void addedEvidenceInvalidatesReviewAndManagerCannotRecordPayment() throws Exception {
        CourseApplication application = completedApplication();
        MvcResult created = mvc.perform(multipart("/api/course-fee-claims")
            .file(claimPart(application.getApplicationId(), "400"))
            .file(pdf("receipt", "receipt.pdf")).file(pdf("certificate", "certificate.pdf")))
            .andExpect(status().isCreated()).andReturn();
        long id = number(created, "$.claimId"); long oldVersion = number(created, "$.version");
        mvc.perform(multipart("/api/course-fee-claims/{id}/attachments", id).file(pdf("file", "extra.pdf")).param("type", "RECEIPT"))
            .andExpect(status().isCreated());
        identity.use(adminId, LoginMode.STAFF);
        MvcResult current = mvc.perform(get("/api/course-fee-claims/{id}", id)).andExpect(status().isOk()).andReturn();
        assertTrue(number(current, "$.version") > oldVersion);
        mvc.perform(post("/api/course-fee-claims/{id}/approve", id).contentType(MediaType.APPLICATION_JSON).content("""
            {"reviewComment":"Old evidence","expectedVersion":%d}
            """.formatted(oldVersion))).andExpect(status().isConflict());
        MvcResult files = mvc.perform(get("/api/course-fee-claims/{id}/attachments", id))
            .andExpect(status().isOk()).andExpect(jsonPath("$.length()").value(3)).andReturn();
        mvc.perform(get("/api/claim-attachments/{id}/download", number(files, "$[0].attachmentId")))
            .andExpect(status().isOk()).andExpect(content().bytes("%PDF-test".getBytes(StandardCharsets.UTF_8)));
        mvc.perform(post("/api/course-fee-claims/{id}/approve", id).contentType(MediaType.APPLICATION_JSON).content("""
            {"reviewComment":"All evidence checked","expectedVersion":%d}
            """.formatted(number(current, "$.version"))))
            .andExpect(status().isOk()).andExpect(jsonPath("$.status").value("APPROVED"));
        mvc.perform(post("/api/course-fee-claims/{id}/reimburse", id).contentType(MediaType.APPLICATION_JSON).content("""
            {"paymentTime":"2030-01-08T09:00:00"}
            """)).andExpect(status().isForbidden());
    }

    // 没有课程或余额的员工仍出现在团队中，读取不会自动分配额度。
    // Employees without training or balances remain listed and reads never allocate allowance.
    @Test
    void teamTrainingIncludesUnallocatedMembersAndProtectsDirectTeamScope() throws Exception {
        identity.use(adminId, LoginMode.STAFF);
        mvc.perform(get("/api/team-training").param("managerId", outsiderId.toString()))
            .andExpect(status().isOk()).andExpect(header().string("Cache-Control", "no-store"))
            .andExpect(jsonPath("$.year").value(2030)).andExpect(jsonPath("$.members.length()").value(1))
            .andExpect(jsonPath("$.members[0].employeeId").value(staffId.intValue()))
            .andExpect(jsonPath("$.members[0].designationName").value("Professional"))
            .andExpect(jsonPath("$.members[0].remainingBudget").isEmpty())
            .andExpect(jsonPath("$.members[0].remainingDays").isEmpty())
            .andExpect(jsonPath("$.members[0].reimbursedThisYear").value(0))
            .andExpect(content().string(not(containsString("password"))));
        mvc.perform(get("/api/team-training/{id}", staffId)).andExpect(status().isOk())
            .andExpect(jsonPath("$.records.length()").value(0)).andExpect(jsonPath("$.member.remainingBudget").isEmpty());
        mvc.perform(get("/api/training-balances/{id}", staffId)).andExpect(status().isNotFound());
        mvc.perform(get("/api/team-training/{id}", outsiderId)).andExpect(status().isForbidden());
        mvc.perform(get("/api/team-training/{id}", adminId)).andExpect(status().isForbidden());
        identity.use(staffId); mvc.perform(get("/api/team-training")).andExpect(status().isForbidden());
        mvc.perform(get("/api/team-training/{id}", staffId)).andExpect(status().isForbidden());
        identity.use(adminId, LoginMode.ADMIN); mvc.perform(get("/api/team-training")).andExpect(status().isForbidden());
        identity.use(null); mvc.perform(get("/api/team-training")).andExpect(status().isForbidden());
    }

    // 只有已批准和已完成课程进入明细，课程停用后仍能查看反馈。
    // Details include only approved/completed courses and retain feedback after course deactivation.
    @Test
    void teamTrainingShowsApprovedCompletedAndFeedbackWithoutPendingRequests() throws Exception {
        CourseApplication completed = completedApplication();
        identity.use(adminId, LoginMode.ADMIN);
        Course course = courses.createCourse("Future Java", categoryId, domainId, providerId, new BigDecimal("100"), java.math.BigDecimal.ONE);
        CourseBatch first = batches.createBatch(course.getCourseId(), LocalDate.of(2030, 1, 14), LocalTime.of(9, 0), 20);
        CourseBatch second = batches.createBatch(course.getCourseId(), LocalDate.of(2030, 1, 15), LocalTime.of(9, 0), 20);
        identity.use(staffId); CourseApplication approved = applications.submitApplication(first.getBatchId(), "Learn", "Emily covers support");
        applications.submitApplication(second.getBatchId(), "Pending request", null);
        identity.use(adminId, LoginMode.STAFF); applications.approveApplication(approved.getApplicationId(), "Relevant", approved.getVersion());
        new TransactionTemplate(transactions).execute(new TransactionCallback<Void>() {
            // 只在测试数据中停用已完成课程，验证历史不依赖公开课程目录。
            // Deactivate the completed course in test data to verify history is independent of the public catalogue.
            @Override public Void doInTransaction(TransactionStatus status) {
                em.find(Course.class, completed.getCourseBatch().getCourse().getCourseId()).deactivate(); return null;
            }
        });
        mvc.perform(get("/api/team-training/{id}", staffId))
            .andExpect(status().isOk()).andExpect(jsonPath("$.records.length()").value(2))
            .andExpect(jsonPath("$.records[?(@.status == 'COMPLETED')].experienceComments").value(org.hamcrest.Matchers.contains("Useful training")))
            .andExpect(jsonPath("$.records[?(@.status == 'APPROVED')].dissemination").value(org.hamcrest.Matchers.contains("Emily covers support")))
            .andExpect(jsonPath("$.member.remainingBudget").value(300))
            .andExpect(content().string(not(containsString("Pending request"))));
    }

    // 金额使用十进制精确累计，以支付年份而不是课程年份或提交年份为准。
    // Sum money exactly in decimal by payment year rather than course or submission year.
    @Test
    void teamTrainingSumsOnlyPaidClaimsInTheRequestedCurrentYear() throws Exception {
        CourseApplication source = completedApplication();
        new TransactionTemplate(transactions).execute(new TransactionCallback<Void>() {
            // 为不同申请准备各状态报销，避免同一申请存在多个非撤回报销。
            // Prepare distinct applications for claim states rather than attaching multiple active claims to one application.
            @Override public Void doInTransaction(TransactionStatus status) {
                CourseApplication original = em.find(CourseApplication.class, source.getApplicationId());
                Employee manager = em.find(Employee.class, adminId);
                String[] amounts = {"100.10", "50.20", "75", "200", "250", "300", "400"};
                for (int index = 0; index < amounts.length; index++) {
                    CourseApplication application = new CourseApplication("Training", null, original.getTrainingBalance(), original.getCourseBatch());
                    application.approve(manager, "Relevant"); application.complete("Useful", 4); em.persist(application);
                    CourseFeeClaim claim = new CourseFeeClaim(new BigDecimal(amounts[index]), application);
                    if (index <= 3) claim.approve(manager, "Checked");
                    if (index <= 2) claim.markReimbursed(LocalDateTime.of(index == 2 ? 2029 : 2030, 1, 2, 9, 0));
                    if (index == 5) claim.reject(manager, "Not eligible");
                    if (index == 6) claim.withdraw();
                    em.persist(claim);
                }
                return null;
            }
        });
        identity.use(adminId, LoginMode.STAFF);
        mvc.perform(get("/api/team-training")).andExpect(status().isOk())
            .andExpect(jsonPath("$.members[0].reimbursedThisYear").value(150.3));
        mvc.perform(get("/api/team-training/{id}", staffId)).andExpect(status().isOk())
            .andExpect(jsonPath("$.member.reimbursedThisYear").value(150.3));
        time.use(LocalDate.of(2029, 12, 31));
        mvc.perform(get("/api/team-training")).andExpect(status().isOk())
            .andExpect(jsonPath("$.year").value(2029)).andExpect(jsonPath("$.members[0].reimbursedThisYear").value(75));
        time.use(LocalDate.of(2031, 1, 1));
        mvc.perform(get("/api/team-training")).andExpect(status().isOk())
            .andExpect(jsonPath("$.members[0].reimbursedThisYear").value(0));
    }

    // 员工离开直属团队后，即使经理保留原页面链接，也不能继续查看详情。
    // After an employee leaves the direct team, an old page link must no longer grant access.
    @Test
    void teamTrainingRechecksReportingRelationshipsOnDetailRequests() throws Exception {
        identity.use(adminId, LoginMode.STAFF);
        mvc.perform(get("/api/team-training/{id}", staffId)).andExpect(status().isOk());
        new TransactionTemplate(transactions).execute(new TransactionCallback<Void>() {
            // 清除测试员工的直属经理，模拟管理员修改汇报关系。
            // Clear the test reporting relationship to simulate an admin change.
            @Override public Void doInTransaction(TransactionStatus status) {
                em.find(Employee.class, staffId).setReportingManager(null); return null;
            }
        });
        mvc.perform(get("/api/team-training/{id}", staffId)).andExpect(status().isForbidden());
        mvc.perform(get("/api/team-training")).andExpect(status().isOk()).andExpect(jsonPath("$.members.length()").value(0));
    }

    // 只有 Admin 入口可读取公司汇总，同一个经理账号从 Staff 登录也不能读取。
    // Only the Admin entrance may read organisation summaries, even for a manager account that also owns Admin.
    @Test
    void adminHomeRequiresAdminEntranceAndPreservesUnallocatedBalances() throws Exception {
        mvc.perform(get("/api/admin/home")).andExpect(status().isOk())
            .andExpect(header().string("Cache-Control", "no-store"))
            .andExpect(jsonPath("$.today").value("2030-01-03"))
            .andExpect(jsonPath("$.summary.employees").value(3))
            .andExpect(jsonPath("$.budget.allocatedEmployees").value(0))
            .andExpect(jsonPath("$.budget.remaining").value(0))
            .andExpect(jsonPath("$.alerts.missingBalance").value(3))
            .andExpect(jsonPath("$.activities.length()").value(0))
            .andExpect(content().string(not(containsString("fixture-hash"))));
        mvc.perform(get("/api/training-balances/{id}", staffId)).andExpect(status().isNotFound());
        identity.use(adminId, LoginMode.STAFF);
        mvc.perform(get("/api/admin/home")).andExpect(status().isForbidden());
        identity.use(staffId, LoginMode.STAFF);
        mvc.perform(get("/api/admin/home")).andExpect(status().isForbidden());
        identity.use(staffId, LoginMode.ADMIN);
        mvc.perform(get("/api/admin/home")).andExpect(status().isForbidden());
        identity.use(null, LoginMode.ADMIN);
        mvc.perform(get("/api/admin/home")).andExpect(status().isForbidden());
    }

    // 统计使用真实当前余额，待审批包括编辑后的申请，读取不会再次扣款。
    // Use actual current balances, include edited pending applications and never deduct money during reads.
    @Test
    void adminHomeCountsPendingAndCurrentBalancesWithoutAnnualAllocationAssumptions() throws Exception {
        CourseBatch batch = newBatch(); balances.initializeBalance(staffId); identity.use(staffId);
        CourseApplication application = applications.submitApplication(batch.getBatchId(), "Learn Java", null);
        new TransactionTemplate(transactions).execute(new TransactionCallback<Void>() {
            // 将待审批申请更新，并加入跨年假期，验证提醒使用假期完整跨度。
            // Update a pending request and add a cross-year holiday to verify full-span holiday detection.
            @Override public Void doInTransaction(TransactionStatus status) {
                em.find(CourseApplication.class, application.getApplicationId()).updateDetails("Updated learning plan", null);
                em.persist(new PublicHoliday("Year-end holiday", LocalDate.of(2030, 12, 31), 2));
                return null;
            }
        });
        identity.use(adminId, LoginMode.ADMIN);
        mvc.perform(get("/api/admin/home")).andExpect(status().isOk())
            .andExpect(jsonPath("$.summary.activeCourses").value(1))
            .andExpect(jsonPath("$.summary.openBatches").value(1))
            .andExpect(jsonPath("$.summary.pendingApplications").value(1))
            .andExpect(jsonPath("$.summary.claimsAwaitingReimbursement").value(0))
            .andExpect(jsonPath("$.budget.remaining").value(500))
            .andExpect(jsonPath("$.budget.referenceEntitlement").value(1000))
            .andExpect(jsonPath("$.budget.allocatedEmployees").value(1))
            .andExpect(jsonPath("$.alerts.missingBalance").value(2))
            .andExpect(jsonPath("$.alerts.missingReportingManager").value(2))
            .andExpect(jsonPath("$.alerts.batchesStartingSoon").value(1))
            .andExpect(jsonPath("$.alerts.nextYearHolidaysMissing").value(false))
            .andExpect(jsonPath("$.activities.length()").value(2));
        assertEquals(0, balances.getBalanceByEmployee(staffId).getRemainingBalance().compareTo(new BigDecimal("500")));
        time.use(LocalDate.of(2030, 1, 7));
        mvc.perform(get("/api/admin/home")).andExpect(status().isOk())
            .andExpect(jsonPath("$.summary.openBatches").value(0))
            .andExpect(jsonPath("$.alerts.batchesStartingSoon").value(0));
    }

    // 只有已批准未支付报销计入待付款，动态保持稳定倒序且不伪造提交时的金额。
    // Count only approved unpaid claims for payment and sort real events without inventing original submission amounts.
    @Test
    void adminHomeSeparatesPaymentQueueFromOtherClaimStatuses() throws Exception {
        CourseApplication source = completedApplication();
        new TransactionTemplate(transactions).execute(new TransactionCallback<Void>() {
            // 分别创建已批准、已支付、待审批、已拒绝和已撤回的独立报销记录。
            // Create separate approved, paid, pending, rejected and withdrawn claim records.
            @Override public Void doInTransaction(TransactionStatus status) {
                CourseApplication original = em.find(CourseApplication.class, source.getApplicationId());
                Employee manager = em.find(Employee.class, adminId);
                for (int i = 0; i < 5; i++) {
                    CourseApplication application = new CourseApplication("Learning", null, original.getTrainingBalance(), original.getCourseBatch());
                    application.approve(manager, "Relevant"); application.complete("Useful", 4); em.persist(application);
                    CourseFeeClaim claim = new CourseFeeClaim(new BigDecimal("100.10"), application);
                    if (i < 2) claim.approve(manager, "Checked");
                    if (i == 1) claim.markReimbursed(LocalDateTime.of(2030, 1, 8, 10, 0));
                    if (i == 3) claim.reject(manager, "Not eligible");
                    if (i == 4) claim.withdraw();
                    em.persist(claim);
                }
                return null;
            }
        });
        identity.use(adminId, LoginMode.ADMIN);
        MvcResult result = mvc.perform(get("/api/admin/home")).andExpect(status().isOk())
            .andExpect(jsonPath("$.summary.claimsAwaitingReimbursement").value(1))
            .andExpect(jsonPath("$.summary.pendingApplications").value(0))
            .andExpect(jsonPath("$.activities[?(@.kind == 'PAYMENT')]").value(org.hamcrest.Matchers.hasSize(1)))
            .andExpect(content().string(not(containsString("submitted a $")))).andReturn();
        List<String> times = JsonPath.read(result.getResponse().getContentAsString(), "$.activities[*].occurredAt");
        for (int i = 1; i < times.size(); i++) assertFalse(LocalDateTime.parse(times.get(i)).isAfter(LocalDateTime.parse(times.get(i - 1))));
    }

    // 使用真实业务服务准备一个将来开课的外部批次。
    // Prepare an external batch scheduled in the future using real services.
    private CourseBatch newBatch() {
        identity.use(adminId, LoginMode.ADMIN);
        Course course = courses.createCourse("Java", categoryId, domainId, providerId, new BigDecimal("500"), java.math.BigDecimal.ONE);
        return batches.createBatch(course.getCourseId(), LocalDate.of(2030, 1, 7), LocalTime.of(9, 0), 20);
    }

    // 准备已完成申请，同时保持调用者为申请员工。
    // Prepare a completed application and leave the caller set to its owner.
    private CourseApplication completedApplication() {
        CourseBatch batch = newBatch();
        balances.initializeBalance(staffId); identity.use(staffId);
        CourseApplication application = applications.submitApplication(batch.getBatchId(), "Learn Java", null);
        identity.use(adminId, LoginMode.STAFF);
        application = applications.approveApplication(application.getApplicationId(), "Relevant", application.getVersion());
        time.use(LocalDate.of(2030, 1, 8)); identity.use(staffId);
        return applications.completeApplication(application.getApplicationId(), "Useful training", 4, application.getVersion());
    }

    // 从 JSON 响应读取数值标识或版本，兼容不同整数表示。
    // Read a numeric ID or version from JSON regardless of its integer representation.
    private long number(MvcResult result, String path) throws Exception {
        Number value = JsonPath.read(result.getResponse().getContentAsString(), path);
        return value.longValue();
    }

    // 构造符合文件头校验的小型 PDF 测试内容。
    // Build small PDF test content satisfying the header check.
    private MockMultipartFile pdf(String part, String name) {
        return new MockMultipartFile(part, name, "application/pdf", "%PDF-test".getBytes(StandardCharsets.UTF_8));
    }

    // 构造报销请求的 application/json 部分。
    // Build the application/json part of a claim request.
    private MockMultipartFile claimPart(Long applicationId, String amount) {
        String json = "{\"applicationId\":" + applicationId + ",\"claimAmount\":" + amount + ",\"personallyPaid\":true}";
        return new MockMultipartFile("claim", "", "application/json", json.getBytes(StandardCharsets.UTF_8));
    }
    // 卡片数据保存在课程上，1–5 级由服务端计算，非法天数不能写入。
    // Persist course card metadata, calculate 1–5 lightning from course duration and reject invalid durations.
    @Test
    void courseCardMetadataRoundTripsAndValidates() throws Exception {
        String body = """
            {"duration":4,"courseFee":100,"courseName":"Gem course","categoryId":%d,"domainId":%d,"providerId":%d,
            "description":"Hands-on development.","difficulty":"ADVANCED"}
            """.formatted(categoryId, domainId, providerId);
        MvcResult result = mvc.perform(post("/api/courses").contentType(MediaType.APPLICATION_JSON).content(body))
            .andExpect(status().isCreated()).andExpect(jsonPath("$.gemCount").value(5))
            .andExpect(jsonPath("$.description").value("Hands-on development."))
            .andExpect(jsonPath("$.standardTrainingDays").doesNotExist()).andReturn();
        Long id = ((Number)JsonPath.read(result.getResponse().getContentAsString(), "$.courseId")).longValue();
        mvc.perform(put("/api/courses/{id}", id).contentType(MediaType.APPLICATION_JSON)
            .content(body.replace("ADVANCED", "BASIC").replace("\"duration\":4", "\"duration\":1")))
            .andExpect(status().isOk()).andExpect(jsonPath("$.gemCount").value(1));
        mvc.perform(put("/api/courses/{id}", id).contentType(MediaType.APPLICATION_JSON)
            .content(body.replace("\"duration\":4", "\"duration\":1.5"))).andExpect(status().isBadRequest());
        identity.use(staffId);
        mvc.perform(get("/api/courses/{id}", id)).andExpect(status().isOk()).andExpect(jsonPath("$.gemCount").value(1));
        mvc.perform(put("/api/courses/{id}", id).contentType(MediaType.APPLICATION_JSON).content(body)).andExpect(status().isForbidden());
    }

    // 上传实际图片后可由员工读取；伪造文件及员工写入被拒绝，删除后恢复无图片状态。
    // Staff may read uploaded images, but disguised files and unauthorized writes fail; removal restores the default state.
    @Test
    void courseCoversRequireAdminAndValidImageContent() throws Exception {
        Course course = courses.createCourse("Cover course", categoryId, domainId, providerId, new BigDecimal("100"), java.math.BigDecimal.ONE);
        java.io.ByteArrayOutputStream bytes = new java.io.ByteArrayOutputStream();
        javax.imageio.ImageIO.write(new java.awt.image.BufferedImage(3, 3, java.awt.image.BufferedImage.TYPE_INT_RGB), "png", bytes);
        MockMultipartFile file = new MockMultipartFile("image", "cover.png", "image/png", bytes.toByteArray());
        String path = "/api/courses/" + course.getCourseId() + "/image";
        mvc.perform(multipart(org.springframework.http.HttpMethod.PUT, path).file(file)).andExpect(status().isNoContent());
        mvc.perform(get("/api/courses/{id}", course.getCourseId())).andExpect(jsonPath("$.imageUrl").value(containsString(path)));
        mvc.perform(multipart(org.springframework.http.HttpMethod.PUT, path)
            .file(new MockMultipartFile("image", "fake.png", "image/png", "not an image".getBytes())))
            .andExpect(status().isBadRequest());
        identity.use(staffId);
        mvc.perform(get(path)).andExpect(status().isOk()).andExpect(content().contentType(MediaType.IMAGE_PNG));
        mvc.perform(multipart(org.springframework.http.HttpMethod.PUT, path).file(file)).andExpect(status().isForbidden());
        mvc.perform(delete(path)).andExpect(status().isForbidden());
        identity.use(adminId, LoginMode.ADMIN);
        mvc.perform(delete(path)).andExpect(status().isNoContent());
        mvc.perform(get(path)).andExpect(status().isNotFound());
    }

}
