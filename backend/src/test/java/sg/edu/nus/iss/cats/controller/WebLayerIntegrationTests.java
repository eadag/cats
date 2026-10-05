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
        mvc.perform(get("/api/courses")).andExpect(status().isOk()).andExpect(jsonPath("$[0].categoryId").value(categoryId.intValue()));
        mvc.perform(get("/api/courses/{id}/batches", batch.getCourse().getCourseId())).andExpect(status().isOk());
        mvc.perform(get("/api/course-batches/{id}", batch.getBatchId())).andExpect(status().isOk()).andExpect(jsonPath("$.batchStatus").value("OPEN"));
        mvc.perform(post("/api/training-balances/{id}", staffId)).andExpect(status().isCreated());
        identity.use(staffId);
        mvc.perform(get("/api/training-balances/me")).andExpect(status().isOk()).andExpect(jsonPath("$.remainingBalance").value(1000));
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
        mvc.perform(post("/api/course-fee-claims/{id}/approve", claimId).contentType(MediaType.APPLICATION_JSON).content("{\"reviewComment\":\"Verified\"}"))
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

    // 使用真实业务服务准备一个将来开课的外部批次。
    // Prepare an external batch scheduled in the future using real services.
    private CourseBatch newBatch() {
        identity.use(adminId, LoginMode.ADMIN);
        Course course = courses.createCourse("Java", categoryId, domainId, providerId);
        return batches.createBatch(course.getCourseId(), LocalDate.of(2030, 1, 7), LocalTime.of(9, 0), BigDecimal.ONE, new BigDecimal("500"));
    }

    // 准备已完成申请，同时保持调用者为申请员工。
    // Prepare a completed application and leave the caller set to its owner.
    private CourseApplication completedApplication() {
        CourseBatch batch = newBatch();
        balances.initializeBalance(staffId); identity.use(staffId);
        CourseApplication application = applications.submitApplication(batch.getBatchId(), "Learn Java");
        identity.use(adminId, LoginMode.STAFF);
        application = applications.approveApplication(application.getApplicationId(), "Relevant", application.getVersion());
        time.use(LocalDate.of(2030, 1, 8)); identity.use(staffId);
        return applications.completeApplication(application.getApplicationId(), "Useful training", application.getVersion());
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
}
