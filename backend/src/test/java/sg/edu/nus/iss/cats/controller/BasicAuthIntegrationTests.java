package sg.edu.nus.iss.cats.controller;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.not;
import java.math.BigDecimal;
import java.net.CookieManager;
import java.net.CookiePolicy;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import com.jayway.jsonpath.JsonPath;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Primary;
import org.springframework.context.annotation.Import;
import sg.edu.nus.iss.cats.entity.*;
import sg.edu.nus.iss.cats.enums.*;
import sg.edu.nus.iss.cats.service.support.TrainingTime;
import java.util.List;
import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.function.Executable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionStatus;
import org.springframework.transaction.support.TransactionCallback;
import org.springframework.transaction.support.TransactionTemplate;
import sg.edu.nus.iss.cats.dto.request.LoginRequest;
import sg.edu.nus.iss.cats.entity.Designation;
import sg.edu.nus.iss.cats.entity.Employee;
import sg.edu.nus.iss.cats.entity.Role;
import sg.edu.nus.iss.cats.service.AuthService;
import sg.edu.nus.iss.cats.service.security.CurrentEmployeeProvider;
import sg.edu.nus.iss.cats.service.security.SessionCurrentEmployeeProvider;

// 使用真实 Session 身份提供器和 H2；随机端口额外验证浏览器式 Cookie 往返，不连接 MySQL。
// Use the real session identity provider and H2; a random port also checks browser-style cookie round trips without MySQL.
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT, properties = {
    "spring.datasource.url=jdbc:h2:mem:basic-auth-tests;MODE=MySQL;DATABASE_TO_LOWER=TRUE;DB_CLOSE_DELAY=-1",
    "logging.level.root=WARN",
    "logging.level.org.springframework=WARN",
    "logging.level.org.hibernate.SQL=WARN",
    "debug=false"
})
@ActiveProfiles("test")
@AutoConfigureMockMvc
@Import(BasicAuthIntegrationTests.ClockConfiguration.class)
class BasicAuthIntegrationTests {
    @TestConfiguration
    static class ClockConfiguration {
        // 固定业务日期，使真实登录后的课程申请测试不受运行日期影响。
        // Fix business dates so applications after real login do not depend on the execution date.
        @Bean @Primary
        TrainingTime fixedTime() {
            return new TrainingTime() {
                // 返回固定的业务日期。
                // Return the fixed business date.
                @Override public LocalDate today() { return LocalDate.of(2030, 1, 3); }

                // 返回固定的业务时间。
                // Return the fixed business timestamp.
                @Override public LocalDateTime now() { return today().atTime(10, 0); }
            };
        }
    }
    private static final String TEST_PASSWORD = "CatsExample123!";
    @Autowired MockMvc mvc;
    @Autowired PasswordEncoder passwordEncoder;
    @Autowired AuthService authService;
    @Autowired CurrentEmployeeProvider currentEmployee;
    @Autowired PlatformTransactionManager transactions;
    @PersistenceContext EntityManager em;
    @LocalServerPort int port;
    Long staffId, adminId, managerId, dualId, outsiderId, batchId, courseId, providerId;
    String passwordHash;

    // 评价接口必须登录，分页参数无效时拒绝，响应不包含员工账号资料。
    // Require authentication, reject invalid pages and omit employee account data from review responses.
    @Test
    void courseReviewEndpointRequiresAuthenticationAndUsesFixedPageSize() throws Exception {
        mvc.perform(get("/api/courses/" + courseId + "/reviews")).andExpect(status().isUnauthorized());
        var session = loginSession("staff");
        mvc.perform(get("/api/courses/" + courseId + "/reviews").session(session))
            .andExpect(status().isOk()).andExpect(jsonPath("$.pageSize").value(4))
            .andExpect(jsonPath("$.page").value(1)).andExpect(jsonPath("$.items").isArray());
        mvc.perform(get("/api/courses/" + courseId + "/reviews?page=0").session(session)).andExpect(status().isBadRequest());
    }

    // 累计接口只使用会话本人身份，支持各角色入口；匿名访问被拒绝。
    // The total endpoint uses session identity in every entrance and rejects anonymous access.
    @Test
    void earnedLightningRequiresSessionAndSupportsAllEntrances() throws Exception {
        mvc.perform(get("/api/course-applications/me/earned-lightning")).andExpect(status().isUnauthorized());
        for (String username : List.of("staff", "manager", "dual")) {
            mvc.perform(get("/api/course-applications/me/earned-lightning").session(loginSession(username)))
                .andExpect(status().isOk()).andExpect(jsonPath("$.total").value(0))
                .andExpect(header().string("Cache-Control", "no-store"));
        }
        mvc.perform(get("/api/course-applications/me/earned-lightning").session(loginSession("dual", LoginMode.ADMIN)))
            .andExpect(status().isOk()).andExpect(jsonPath("$.total").value(0));
    }

    // 提交真实 BCrypt 密码的测试员工，保证登录接口读取的是数据库记录。
    // Commit employees with real BCrypt hashes so login reads actual database records.
    @BeforeEach
    void setup() {
        passwordHash = passwordEncoder.encode(TEST_PASSWORD);
        new TransactionTemplate(transactions).execute(new TransactionCallback<Void>() {
            // 清理专属测试库后创建员工和管理员，彼此拥有不同权限。
            // Reset the dedicated test database and create a staff member and admin with distinct permissions.
            @Override
            public Void doInTransaction(TransactionStatus status) {
                for (String entity : List.of("ClaimAttachment", "CourseFeeClaim", "CourseApplication", "CourseBatch", "Course", "EmployeeTrainingBalance")) {
                    em.createQuery("delete from " + entity).executeUpdate();
                }
                em.createNativeQuery("delete from employee_role").executeUpdate();
                em.createNativeQuery("update employee set reporting_manager_id = null").executeUpdate();
                em.createQuery("delete from Employee").executeUpdate();
                em.createQuery("delete from Role").executeUpdate();
                em.createQuery("delete from Designation").executeUpdate();
                for (String entity : List.of("CourseCategory", "CourseDomain", "TrainingProvider", "PublicHoliday")) {
                    em.createQuery("delete from " + entity).executeUpdate();
                }
                Role staffRole = new Role("staff", "Staff"), adminRole = new Role("admin", "Admin");
                Role managerRole = new Role("manager", "Manager");
                em.persist(staffRole); em.persist(adminRole); em.persist(managerRole);
                Designation designation = new Designation("Professional", new BigDecimal("1000"), new BigDecimal("10"));
                em.persist(designation);
                Employee staff = new Employee("staff", passwordHash, "Staff Example", "staff@example.com", "Developer", null, designation);
                staff.addRole(staffRole); em.persist(staff); staffId = staff.getEmployeeId();
                Employee admin = new Employee("admin", passwordHash, "Admin Example", "admin@example.com", "Administrator", null, designation);
                admin.addRole(adminRole); em.persist(admin); adminId = admin.getEmployeeId();
                Employee manager = new Employee("manager", passwordHash, "Manager Example", "manager@example.com", "Manager", null, designation);
                manager.addRole(managerRole); em.persist(manager); managerId = manager.getEmployeeId();
                staff.setReportingManager(manager);
                Employee dual = new Employee("dual", passwordHash, "Dual Example", "dual@example.com", "Administrator", manager, designation);
                dual.addRole(staffRole); dual.addRole(adminRole); em.persist(dual); dualId = dual.getEmployeeId();
                Employee outsider = new Employee("outsider", passwordHash, "Outsider", "outsider@example.com", "Developer", null, designation);
                outsider.addRole(staffRole); em.persist(outsider); outsiderId = outsider.getEmployeeId();
                for (Employee employee : List.of(staff, manager, dual)) {
                    em.persist(new EmployeeTrainingBalance(employee, new BigDecimal("1000"), BigDecimal.TEN, designation));
                }
                CourseCategory category = new CourseCategory(CourseCategoryName.EXTERNAL, "EXT"); em.persist(category);
                CourseDomain domain = new CourseDomain("TECH", CourseDomainName.TECHNOLOGY, true); em.persist(domain);
                TrainingProvider provider = new TrainingProvider("Provider", "p@example.com", "123", "https://example.com");
                em.persist(provider); providerId = provider.getProviderId();
                Course course = new Course("Java", category, domain, provider, new BigDecimal("100"), java.math.BigDecimal.ONE); em.persist(course); courseId = course.getCourseId();
                CourseBatch batch = new CourseBatch(course, CourseBatchStatus.OPEN, LocalDate.of(2030, 1, 7), LocalTime.of(9, 0), 20);
                em.persist(batch); batchId = batch.getBatchId();
                return null;
            }
        });
    }

    // 首页使用真实登录身份，匿名、普通员工和 Admin 入口不能读取经理团队数据。
    // Use real login identity; anonymous callers, ordinary staff and the Admin entrance cannot read manager team data.
    @Test
    void managerDashboardRequiresManagerStaffSessionAndHandlesEmptyTeam() throws Exception {
        mvc.perform(get("/api/manager/dashboard")).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/manager/dashboard").session(loginSession("staff")))
            .andExpect(status().isForbidden());
        new TransactionTemplate(transactions).execute(new TransactionCallback<Void>() {
            // 让测试经理同时拥有 Admin 角色，以验证入口隔离而非仅检查角色。
            // Give the test manager an Admin role to verify entrance isolation, not just role membership.
            @Override public Void doInTransaction(TransactionStatus status) {
                em.find(Employee.class, managerId).addRole(em.find(Role.class, "admin"));
                return null;
            }
        });
        mvc.perform(get("/api/manager/dashboard").session(loginSession("manager", LoginMode.ADMIN)))
            .andExpect(status().isForbidden());
        mvc.perform(get("/api/manager/dashboard").session(loginSession("manager")))
            .andExpect(status().isOk()).andExpect(header().string("Cache-Control", "no-store"))
            .andExpect(jsonPath("$.fullName").value("Manager Example"))
            .andExpect(jsonPath("$.pendingClaims").value(0)).andExpect(jsonPath("$.applications").isEmpty());
    }

    // 覆盖直属范围、申请状态、待审批报销统计、跨周末跨度与内部半天，读取不会改动业务数据。
    // Cover direct-team scope, application states, pending claims, weekend spans and internal half-days without mutating business data.
    @Test
    void managerDashboardMatchesFrontendContractAndExcludesUnrelatedRecords() throws Exception {
        new TransactionTemplate(transactions).execute(new TransactionCallback<Void>() {
            // 创建专属 H2 测试记录，真实 MySQL 数据不受影响。
            // Create fixtures in dedicated H2 only; real MySQL data remains untouched.
            @Override public Void doInTransaction(TransactionStatus status) {
                Course course = em.find(Course.class, courseId);
                Course spanCourse = new Course("Calendar span", course.getCourseCategory(), course.getCourseDomain(), course.getTrainingProvider(), course.getCourseFee(), new BigDecimal("5")); em.persist(spanCourse);
                CourseBatch span = new CourseBatch(spanCourse, CourseBatchStatus.OPEN, LocalDate.of(2030, 1, 4), LocalTime.of(9, 0), 20);
                em.persist(span);
                for (ApplicationStatus state : ApplicationStatus.values()) {
                    dashboardApplication(staffId, span, state);
                }
                CourseCategory internal = new CourseCategory(CourseCategoryName.INTERNAL, "INT"); em.persist(internal);
                Course halfCourse = new Course("Internal half day", internal, course.getCourseDomain(), course.getTrainingProvider(), new BigDecimal("100"), new BigDecimal("0.5"));
                em.persist(halfCourse);
                CourseBatch half = new CourseBatch(halfCourse, CourseBatchStatus.OPEN, LocalDate.of(2030, 1, 9), LocalTime.of(13, 0), 20); em.persist(half);
                dashboardApplication(dualId, half, ApplicationStatus.APPROVED);
                Employee outsider = em.find(Employee.class, outsiderId);
                em.persist(new EmployeeTrainingBalance(outsider, new BigDecimal("1000"), BigDecimal.TEN, outsider.getDesignation()));
                for (Long ownerId : List.of(staffId, outsiderId, managerId)) {
                    CourseApplication completed = dashboardApplication(ownerId, span, ApplicationStatus.COMPLETED);
                    em.persist(new CourseFeeClaim(new BigDecimal("50"), completed));
                    if (!ownerId.equals(staffId)) dashboardApplication(ownerId, span, ApplicationStatus.APPLIED);
                }
                for (ClaimStatus state : ClaimStatus.values()) {
                    if (state == ClaimStatus.SUBMITTED) continue;
                    CourseApplication completed = dashboardApplication(staffId, span, ApplicationStatus.COMPLETED);
                    CourseFeeClaim claim = new CourseFeeClaim(new BigDecimal("50"), completed); em.persist(claim); em.flush();
                    em.createQuery("update CourseFeeClaim c set c.status = :state where c.claimId = :id")
                        .setParameter("state", state).setParameter("id", claim.getClaimId()).executeUpdate();
                }
                return null;
            }
        });
        MockHttpSession session = loginSession("manager");
        MvcResult first = mvc.perform(get("/api/manager/dashboard").session(session)
                .param("managerId", outsiderId.toString()))
            .andExpect(status().isOk()).andExpect(jsonPath("$.applications.length()").value(4))
            .andExpect(jsonPath("$.pendingClaims").value(1))
            .andExpect(jsonPath("$.applications[*].status", org.hamcrest.Matchers.hasItems("APPLIED", "UPDATED", "APPROVED")))
            .andExpect(jsonPath("$.applications[?(@.courseName == 'Java')].endDate", org.hamcrest.Matchers.everyItem(org.hamcrest.Matchers.is("2030-01-08"))))
            .andExpect(jsonPath("$.applications[?(@.courseName == 'Internal half day')].endDate", org.hamcrest.Matchers.contains("2030-01-09")))
            .andExpect(jsonPath("$.applications[?(@.courseName == 'Internal half day')].duration", org.hamcrest.Matchers.contains(0.5)))
            .andExpect(jsonPath("$.applications[?(@.courseName == 'Internal half day')].startTime", org.hamcrest.Matchers.contains("13:00:00")))
            .andExpect(content().string(not(containsString("Outsider"))))
            .andExpect(content().string(not(containsString("password"))))
            .andExpect(content().string(not(containsString("remainingBalance")))).andReturn();
        mvc.perform(get("/api/manager/dashboard").session(session)).andExpect(status().isOk())
            .andExpect(content().json(first.getResponse().getContentAsString()));
        new TransactionTemplate(transactions).execute(new TransactionCallback<Void>() {
            // 首页请求不会写入实体版本或余额。
            // Dashboard requests do not update entity versions or balances.
            @Override public Void doInTransaction(TransactionStatus status) {
                assertEquals(0L, em.createQuery("select count(a) from CourseApplication a where a.version <> 0", Long.class).getSingleResult());
                assertEquals(0, em.find(EmployeeTrainingBalance.class, staffId).getRemainingBalance().compareTo(new BigDecimal("1000")));
                return null;
            }
        });
    }

    // 调整直属关系或撤销经理角色后，已有会话下一次读取立即采用最新权限。
    // Reassignment and manager-role revocation take effect on the existing session's next read.
    @Test
    void managerDashboardRechecksReportingScopeAndRole() throws Exception {
        MockHttpSession manager = loginSession("manager");
        submitApplication(loginSession("staff"));
        mvc.perform(get("/api/manager/dashboard").session(manager))
            .andExpect(status().isOk()).andExpect(jsonPath("$.applications.length()").value(1));
        new TransactionTemplate(transactions).execute(new TransactionCallback<Void>() {
            // 从测试经理的直属团队移出员工。
            // Remove the employee from the test manager's direct team.
            @Override public Void doInTransaction(TransactionStatus status) {
                em.find(Employee.class, staffId).setReportingManager(null); return null;
            }
        });
        mvc.perform(get("/api/manager/dashboard").session(manager))
            .andExpect(status().isOk()).andExpect(jsonPath("$.applications").isEmpty());
        new TransactionTemplate(transactions).execute(new TransactionCallback<Void>() {
            // 保留 Staff 登录资格，仅撤销经理权限。
            // Preserve Staff login eligibility while revoking manager access.
            @Override public Void doInTransaction(TransactionStatus status) {
                Employee employee = em.find(Employee.class, managerId);
                employee.addRole(em.find(Role.class, "staff")); employee.removeRole(em.find(Role.class, "manager")); return null;
            }
        });
        mvc.perform(get("/api/manager/dashboard").session(manager)).andExpect(status().isForbidden());
    }

    // 在测试事务内建立指定状态的记录，模拟已有历史而不触发真实审批流程。
    // Seed a requested state inside a test transaction to represent existing history without running live approvals.
    private CourseApplication dashboardApplication(Long ownerId, CourseBatch batch, ApplicationStatus state) {
        CourseApplication application = new CourseApplication("Dashboard fixture", null,
                em.find(EmployeeTrainingBalance.class, ownerId), batch);
        em.persist(application); em.flush();
        em.createQuery("update CourseApplication a set a.applicationStatus = :state where a.applicationId = :id")
            .setParameter("state", state).setParameter("id", application.getApplicationId()).executeUpdate();
        em.refresh(application);
        return application;
    }

    // 管理员能够读取全公司申请，Staff 入口即使拥有 Admin 角色也不能访问。
    // Admin can read all applications; the Staff entrance remains denied even for an account with an Admin role.
    @Test
    void organisationApplicationsAreAdminOnlyAndReadOnly() throws Exception {
        MockHttpSession staff = loginSession("staff");
        MockHttpSession dual = loginSession("dual");
        submitApplication(staff); submitApplication(dual);
        mvc.perform(get("/api/course-applications")).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/course-applications").session(staff)).andExpect(status().isForbidden());
        mvc.perform(get("/api/course-applications").session(dual)).andExpect(status().isForbidden());
        MockHttpSession admin = loginSession("admin", LoginMode.ADMIN);
        mvc.perform(get("/api/course-applications").session(admin)).andExpect(status().isOk())
            .andExpect(jsonPath("$.length()").value(2)).andExpect(header().string("Cache-Control", "no-store"))
            .andExpect(content().string(not(containsString(passwordHash))));
        mvc.perform(get("/api/course-applications").session(admin)).andExpect(jsonPath("$.length()").value(2));
    }

    // 固定分类初始化可重复调用，只补缺失值并保留已有 EXT 代码。
    // Fixed category initialization is repeatable, adds only missing values and retains the existing EXT code.
    @Test
    void categoryInitializationRequiresAdminAndPreservesExistingRecords() throws Exception {
        MockHttpSession staff = loginSession("staff");
        mvc.perform(post("/api/course-categories/initialize").session(staff)).andExpect(status().isForbidden());
        MockHttpSession admin = loginSession("admin", LoginMode.ADMIN);
        mvc.perform(post("/api/course-categories/initialize").session(admin)).andExpect(status().isOk())
            .andExpect(jsonPath("$.length()").value(3)).andExpect(content().string(containsString("EXT")));
        mvc.perform(post("/api/course-categories/initialize").session(admin)).andExpect(status().isOk())
            .andExpect(jsonPath("$.length()").value(3));
        mvc.perform(get("/api/course-categories").session(staff)).andExpect(status().isOk())
            .andExpect(jsonPath("$.length()").value(3));
    }

    // 正确凭证建立新会话并保存员工 ID 和入口；匿名会话被替换，资料查询不暴露密码。
    // Valid credentials replace an anonymous session with employee ID and entrance, and profile reads expose no password.
    @Test
    void successfulLoginCreatesFreshSessionAndIdentifiesEmployee() throws Exception {
        assertInstanceOf(SessionCurrentEmployeeProvider.class, currentEmployee);
        MockHttpSession oldSession = new MockHttpSession();
        oldSession.setAttribute("oldValue", "should not survive");
        MvcResult login = mvc.perform(post("/api/auth/login").session(oldSession)
            .contentType(MediaType.APPLICATION_JSON).content(credentials(" staff ", TEST_PASSWORD)))
            .andExpect(status().isOk()).andExpect(jsonPath("$.valid").value(true))
            .andExpect(header().string("Cache-Control", "no-store"))
            .andExpect(content().string(not(containsString(TEST_PASSWORD))))
            .andExpect(content().string(not(containsString(passwordHash))))
            .andReturn();
        MockHttpSession session = (MockHttpSession) login.getRequest().getSession(false);
        assertNotNull(session);
        assertTrue(oldSession.isInvalid());
        assertNotEquals(oldSession.getId(), session.getId());
        assertEquals(staffId, session.getAttribute(SessionCurrentEmployeeProvider.EMPLOYEE_ID_ATTRIBUTE));
        assertEquals(1800, session.getMaxInactiveInterval());
        assertEquals(LoginMode.STAFF, session.getAttribute(SessionCurrentEmployeeProvider.LOGIN_MODE_ATTRIBUTE));
        assertEquals(2, java.util.Collections.list(session.getAttributeNames()).size());
        mvc.perform(get("/api/employees/me").session(session))
            .andExpect(status().isOk()).andExpect(jsonPath("$.employeeId").value(staffId.intValue()))
            .andExpect(jsonPath("$.roles[0].roleName").value("Staff"))
            .andExpect(content().string(not(containsString("password"))));
    }

    // 不存在账号和错误密码返回一致的 401，且不会创建任何新会话。
    // Unknown accounts and wrong passwords return identical 401 responses without creating sessions.
    @Test
    void wrongCredentialsReturnTheSameFailureWithoutSession() throws Exception {
        MvcResult missing = mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
            .content(credentials("unknown", TEST_PASSWORD)))
            .andExpect(status().isUnauthorized()).andExpect(jsonPath("$.valid").value(false)).andReturn();
        MvcResult wrong = mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
            .content(credentials("staff", "wrong-password")))
            .andExpect(status().isUnauthorized()).andExpect(jsonPath("$.valid").value(false)).andReturn();
        assertEquals(missing.getResponse().getContentAsString(), wrong.getResponse().getContentAsString());
        assertNull(missing.getRequest().getSession(false));
        assertNull(wrong.getRequest().getSession(false));
    }

    // 必填项和 JSON 格式不正确时返回 400，响应中不包含输入的密码。
    // Return 400 for missing fields or malformed JSON without echoing the supplied password.
    @Test
    void invalidRequestsDoNotLeakPasswords() throws Exception {
        mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON).content("{\"password\":\"private-test-value\"}"))
            .andExpect(status().isBadRequest()).andExpect(jsonPath("$.fieldErrors.username").exists())
            .andExpect(content().string(not(containsString("private-test-value"))));
        mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON).content(credentials("staff", " ")))
            .andExpect(status().isBadRequest());
        mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON).content("{\"password\":\"unfinished-private-value"))
            .andExpect(status().isBadRequest()).andExpect(content().string(not(containsString("unfinished-private-value"))));
        mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_FORM_URLENCODED).content("username=staff&password=secret"))
            .andExpect(status().isUnsupportedMediaType());
        assertEquals("LoginRequest[password=REDACTED]", new LoginRequest("staff", TEST_PASSWORD, LoginMode.STAFF).toString());
    }

    // 密码空格具有意义；超过 BCrypt 字节上限的输入失败，不会被截断后接受。
    // Password whitespace matters, and input beyond BCrypt's byte limit is rejected rather than truncated.
    @Test
    void verificationPreservesPasswordAndRejectsOversizedInput() throws Exception {
        assertTrue(authService.verifyCredentials(null, TEST_PASSWORD, LoginMode.STAFF).isEmpty());
        assertTrue(authService.verifyCredentials("staff", null, LoginMode.STAFF).isEmpty());
        assertTrue(authService.verifyCredentials("staff", " " + TEST_PASSWORD + " ", LoginMode.STAFF).isEmpty());
        assertTrue(authService.verifyCredentials("staff", "x".repeat(73), LoginMode.STAFF).isEmpty());
        mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON).content(credentials("staff", "密".repeat(25))))
            .andExpect(status().isUnauthorized()).andExpect(jsonPath("$.valid").value(false));
        assertEquals(staffId, authService.verifyCredentials("staff", TEST_PASSWORD, LoginMode.STAFF).orElseThrow());
    }

    // 无会话访问返回 401；请求头和请求参数不能冒充登录身份，也不会生成空会话。
    // Anonymous access returns 401; headers and parameters cannot impersonate a session or create an empty one.
    @Test
    void anonymousRequestsCannotSupplyTheirOwnEmployeeId() throws Exception {
        MvcResult result = mvc.perform(get("/api/employees/me").header("X-Employee-Id", adminId)
            .header("X-Role", "ADMIN").param("employeeId", adminId.toString()))
            .andExpect(status().isUnauthorized()).andExpect(jsonPath("$.status").value(401)).andReturn();
        assertNull(result.getRequest().getSession(false));
        MockHttpSession malformed = new MockHttpSession();
        malformed.setAttribute(SessionCurrentEmployeeProvider.EMPLOYEE_ID_ATTRIBUTE, "not-a-server-Long-id");
        mvc.perform(get("/api/employees/me").session(malformed)).andExpect(status().isUnauthorized());
    }

    // 伪造员工 ID 或角色不能获得管理权限，真正的 Admin 入口仍可执行管理查询。
    // Forged employee IDs or roles cannot grant administration, while a real Admin entrance permits management queries.
    @Test
    void staffCannotGainAdminPermissionsThroughLoginInput() throws Exception {
        String json = "{\"username\":\"staff\",\"password\":\"" + TEST_PASSWORD + "\",\"employeeId\":" + adminId + ",\"roles\":[\"ADMIN\"],\"loginMode\":\"STAFF\"}";
        MvcResult result = mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON).content(json))
            .andExpect(status().isOk()).andReturn();
        MockHttpSession session = (MockHttpSession) result.getRequest().getSession(false);
        mvc.perform(get("/api/roles").session(session)).andExpect(status().isForbidden());
        MockHttpSession admin = loginSession("admin");
        mvc.perform(get("/api/roles").session(admin)).andExpect(status().isOk());
    }

    // 退出登录后服务器会话失效；没有登录及重复退出也能正常完成。
    // Logout invalidates the server session; anonymous and repeated logout also complete successfully.
    @Test
    void logoutInvalidatesSessionAndIsIdempotent() throws Exception {
        final MockHttpSession session = loginSession("staff");
        mvc.perform(post("/api/auth/logout").session(session)).andExpect(status().isNoContent());
        assertTrue(session.isInvalid());
        assertThrows(IllegalStateException.class, new Executable() {
            // 失效会话中的员工 ID 应无法再读取。
            // The employee ID must no longer be readable from an invalidated session.
            @Override
            public void execute() { session.getAttribute(SessionCurrentEmployeeProvider.EMPLOYEE_ID_ATTRIBUTE); }
        });
        mvc.perform(get("/api/employees/me")).andExpect(status().isUnauthorized());
        MvcResult again = mvc.perform(post("/api/auth/logout")).andExpect(status().isNoContent()).andReturn();
        assertNull(again.getRequest().getSession(false));
    }

    // 有效会话必须先退出才能重新登录；被拒绝的切换不得改变原会话。
    // An active session must log out before another login; a rejected switch must preserve the original session.
    @Test
    void accountOrEntranceSwitchRequiresLogout() throws Exception {
        MockHttpSession staff = loginSession("dual", LoginMode.STAFF);
        String oldId = staff.getId();
        mvc.perform(post("/api/auth/login").session(staff).contentType(MediaType.APPLICATION_JSON)
            .content(credentials("dual", TEST_PASSWORD, LoginMode.ADMIN)))
            .andExpect(status().isConflict());
        mvc.perform(post("/api/auth/login").session(staff).contentType(MediaType.APPLICATION_JSON)
            .content(credentials("admin", TEST_PASSWORD, LoginMode.ADMIN)))
            .andExpect(status().isConflict());
        assertFalse(staff.isInvalid());
        assertEquals(oldId, staff.getId());
        mvc.perform(get("/api/auth/me").session(staff))
            .andExpect(status().isOk()).andExpect(jsonPath("$.loginMode").value("STAFF"));
        mvc.perform(post("/api/auth/logout").session(staff)).andExpect(status().isNoContent());
        assertTrue(staff.isInvalid());
        MockHttpSession admin = loginSession("dual", LoginMode.ADMIN);
        assertNotEquals(oldId, admin.getId());
        mvc.perform(get("/api/auth/me").session(admin))
            .andExpect(status().isOk()).andExpect(jsonPath("$.employeeId").value(dualId.intValue()))
            .andExpect(jsonPath("$.loginMode").value("ADMIN")).andExpect(jsonPath("$.canApprove").value(false));
        mvc.perform(get("/api/roles").session(admin)).andExpect(status().isOk());
    }

    // 用真实 HTTP 客户端自动保存 Cookie，验证登录、后续请求、退出及退出后的拒绝访问。
    // Let a real HTTP client retain cookies and verify login, follow-up requests, logout and denial after logout.
    @Test
    void realHttpCookieKeepsLoginUntilLogout() throws Exception {
        CookieManager cookies = new CookieManager(null, CookiePolicy.ACCEPT_ALL);
        try (HttpClient client = HttpClient.newBuilder().cookieHandler(cookies).connectTimeout(Duration.ofSeconds(5)).build()) {
            HttpResponse<String> login = send(client, "POST", "/api/auth/login", credentials("staff", TEST_PASSWORD));
            assertEquals(200, login.statusCode());
            assertFalse(cookies.getCookieStore().getCookies().isEmpty());
            assertFalse(login.body().contains(TEST_PASSWORD));
            HttpResponse<String> profile = send(client, "GET", "/api/employees/me", null);
            assertEquals(200, profile.statusCode());
            assertTrue(profile.body().contains("\"employeeId\":" + staffId));
            assertEquals(403, send(client, "GET", "/api/roles", null).statusCode());
            assertEquals(204, send(client, "POST", "/api/auth/logout", "{}").statusCode());
            assertEquals(401, send(client, "GET", "/api/employees/me", null).statusCode());
        }
    }

    // 入口必填且只有两个值；正确密码也不能赋予账号未拥有的入口资格。
    // The entrance is required and has only two values; a correct password cannot grant an unassigned entrance.
    @Test
    void loginModesAreValidatedAgainstAssignedRoles() throws Exception {
        String missingMode = "{\"username\":\"staff\",\"password\":\"" + TEST_PASSWORD + "\"}";
        mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON).content(missingMode))
            .andExpect(status().isBadRequest()).andExpect(jsonPath("$.fieldErrors.loginMode").exists());
        mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
            .content(credentials("manager", TEST_PASSWORD).replace("STAFF", "MANAGER")))
            .andExpect(status().isBadRequest());
        for (String username : List.of("staff", "manager")) {
            MvcResult denied = mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                .content(credentials(username, TEST_PASSWORD, LoginMode.ADMIN)))
                .andExpect(status().isForbidden()).andReturn();
            assertNull(denied.getRequest().getSession(false));
        }
        MvcResult denied = mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
            .content(credentials("admin", TEST_PASSWORD, LoginMode.STAFF)))
            .andExpect(status().isForbidden()).andReturn();
        assertNull(denied.getRequest().getSession(false));
        mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
            .content(credentials("staff", "wrong", LoginMode.ADMIN)))
            .andExpect(status().isUnauthorized());
    }

    // 只有 Manager 角色的账号从 Staff 登录一次，既能申请课程也能审批直属下属，且不能自审。
    // A Manager-only account logs in once through Staff, submits personal training and reviews direct reports without self-approval.
    @Test
    void managerUsesPersonalAndApprovalFunctionsInTheSameStaffSession() throws Exception {
        MockHttpSession staff = loginSession("staff");
        MvcResult subordinate = submitApplication(staff);
        MockHttpSession manager = loginSession("manager");
        String sessionId = manager.getId();
        mvc.perform(get("/api/auth/me").session(manager))
            .andExpect(status().isOk()).andExpect(jsonPath("$.loginMode").value("STAFF"))
            .andExpect(jsonPath("$.canApprove").value(true));
        mvc.perform(get("/api/employees/me").session(manager))
            .andExpect(status().isOk()).andExpect(jsonPath("$.roles.length()").value(1))
            .andExpect(jsonPath("$.roles[0].roleName").value("Manager"));
        MvcResult own = submitApplication(manager);
        mvc.perform(get("/api/course-applications/me").session(manager))
            .andExpect(status().isOk()).andExpect(jsonPath("$.length()").value(1));
        mvc.perform(get("/api/course-applications/team").session(manager)).andExpect(status().isOk());
        mvc.perform(get("/api/course-fee-claims/me").session(manager)).andExpect(status().isOk());
        mvc.perform(get("/api/course-fee-claims/team").session(manager)).andExpect(status().isOk());
        mvc.perform(get("/api/training-balances/me").session(manager))
            .andExpect(status().isOk()).andExpect(jsonPath("$.remainingBalance").value(900));
        mvc.perform(post("/api/course-applications/{id}/approve", number(own, "$.applicationId"))
            .session(manager).contentType(MediaType.APPLICATION_JSON).content(reviewBody(own)))
            .andExpect(status().isForbidden());
        mvc.perform(post("/api/course-applications/{id}/approve", number(subordinate, "$.applicationId"))
            .session(staff).contentType(MediaType.APPLICATION_JSON).content(reviewBody(subordinate)))
            .andExpect(status().isForbidden());
        mvc.perform(post("/api/course-applications/{id}/approve", number(subordinate, "$.applicationId"))
            .session(manager).contentType(MediaType.APPLICATION_JSON).content(reviewBody(subordinate)))
            .andExpect(status().isOk()).andExpect(jsonPath("$.applicationStatus").value("APPROVED"));
        mvc.perform(get("/api/employees/{id}", outsiderId).session(manager)).andExpect(status().isForbidden());
        mvc.perform(get("/api/roles").session(manager)).andExpect(status().isForbidden());
        assertEquals(sessionId, manager.getId());
        assertEquals(LoginMode.STAFF, manager.getAttribute(SessionCurrentEmployeeProvider.LOGIN_MODE_ATTRIBUTE));
    }

    // 普通 Staff 看不到审批能力，修改请求头或参数也不能把当前入口变为 Admin。
    // Ordinary Staff has no approval capability, and headers or parameters cannot turn the current entrance into Admin.
    @Test
    void ordinaryStaffCannotApproveOrChangeEntranceInBusinessRequests() throws Exception {
        MockHttpSession staff = loginSession("staff");
        mvc.perform(get("/api/auth/me").session(staff))
            .andExpect(status().isOk()).andExpect(jsonPath("$.canApprove").value(false));
        mvc.perform(get("/api/course-applications/team").session(staff)).andExpect(status().isForbidden());
        mvc.perform(get("/api/course-fee-claims/team").session(staff)).andExpect(status().isForbidden());
        mvc.perform(get("/api/roles").session(staff).param("loginMode", "ADMIN").header("X-Role", "ADMIN"))
            .andExpect(status().isForbidden());
        assertEquals(LoginMode.STAFF, staff.getAttribute(SessionCurrentEmployeeProvider.LOGIN_MODE_ATTRIBUTE));
    }

    // 同一账号的 Staff 会话不继承 Admin 特权；Admin 会话维护系统但不能使用个人申请和报销入口。
    // A dual-role account's Staff session inherits no Admin privileges; its Admin session maintains the system but cannot use personal application or claim entrances.
    @Test
    void dualRoleAccountUsesOnlyTheSelectedEntrance() throws Exception {
        MockHttpSession staff = loginSession("dual", LoginMode.STAFF);
        mvc.perform(get("/api/roles").session(staff)).andExpect(status().isForbidden());
        mvc.perform(get("/api/employees/{id}", outsiderId).session(staff)).andExpect(status().isForbidden());
        submitApplication(staff);
        mvc.perform(post("/api/auth/logout").session(staff)).andExpect(status().isNoContent());
        MockHttpSession admin = loginSession("dual", LoginMode.ADMIN);
        mvc.perform(get("/api/roles").session(admin)).andExpect(status().isOk());
        mvc.perform(get("/api/employees/{id}", outsiderId).session(admin)).andExpect(status().isOk());
        mvc.perform(get("/api/course-applications/me").session(admin)).andExpect(status().isForbidden());
        mvc.perform(get("/api/course-fee-claims/me").session(admin)).andExpect(status().isForbidden());
        mvc.perform(get("/api/training-balances/me").session(admin)).andExpect(status().isForbidden());
        mvc.perform(get("/api/course-applications/team").session(admin)).andExpect(status().isForbidden());
        mvc.perform(post("/api/course-applications").session(admin).contentType(MediaType.APPLICATION_JSON)
            .content("{\"batchId\":" + batchId + ",\"justification\":\"Personal training\"}"))
            .andExpect(status().isForbidden());
    }

    // 停用课程、批次和培训机构的读取特权也必须来自当前 Admin 入口。
    // Privileged reads of inactive courses, their batches and providers must also come from the current Admin entrance.
    @Test
    void inactiveRecordPrivilegesDoNotLeakIntoStaffSessions() throws Exception {
        new TransactionTemplate(transactions).execute(new TransactionCallback<Void>() {
            // 为查看权限测试停用现有参考记录。
            // Deactivate fixture records for read-permission tests.
            @Override public Void doInTransaction(TransactionStatus status) {
                em.find(Course.class, courseId).deactivate();
                em.find(TrainingProvider.class, providerId).deactivate();
                return null;
            }
        });
        MockHttpSession staff = loginSession("dual", LoginMode.STAFF);
        for (String path : List.of("/api/courses/" + courseId, "/api/course-batches/" + batchId, "/api/training-providers/" + providerId)) {
            mvc.perform(get(path).session(staff)).andExpect(status().isForbidden());
        }
        mvc.perform(post("/api/auth/logout").session(staff)).andExpect(status().isNoContent());
        MockHttpSession admin = loginSession("dual", LoginMode.ADMIN);
        for (String path : List.of("/api/courses/" + courseId, "/api/course-batches/" + batchId, "/api/training-providers/" + providerId)) {
            mvc.perform(get(path).session(admin)).andExpect(status().isOk());
        }
    }

    // 移除 Manager 角色但保留 Staff 后，会话仍能使用个人功能，审批权限立即消失。
    // Removing Manager while retaining Staff preserves personal features but immediately removes approval access.
    @Test
    void removingManagerRoleUpdatesTheExistingStaffSession() throws Exception {
        MockHttpSession manager = loginSession("manager");
        new TransactionTemplate(transactions).execute(new TransactionCallback<Void>() {
            // 撤销经理资格，同时保留普通员工资格。
            // Revoke manager eligibility while retaining ordinary staff eligibility.
            @Override public Void doInTransaction(TransactionStatus status) {
                Employee employee = em.find(Employee.class, managerId);
                employee.addRole(em.find(Role.class, "staff"));
                employee.removeRole(em.find(Role.class, "manager"));
                return null;
            }
        });
        mvc.perform(get("/api/auth/me").session(manager))
            .andExpect(status().isOk()).andExpect(jsonPath("$.canApprove").value(false));
        mvc.perform(get("/api/course-applications/me").session(manager)).andExpect(status().isOk());
        mvc.perform(get("/api/course-applications/team").session(manager)).andExpect(status().isForbidden());
    }

    // Admin 角色被撤销后旧会话不能继续管理，仍可以退出并从 Staff 入口重新登录。
    // A revoked Admin role disables the old management session while still allowing logout and a new Staff login.
    @Test
    void revokedEntranceCannotKeepUsingAnExistingSession() throws Exception {
        MockHttpSession admin = loginSession("dual", LoginMode.ADMIN);
        new TransactionTemplate(transactions).execute(new TransactionCallback<Void>() {
            // 删除该员工的 Admin 角色，保留其 Staff 角色。
            // Remove the employee's Admin role while retaining Staff.
            @Override public Void doInTransaction(TransactionStatus status) {
                em.find(Employee.class, dualId).removeRole(em.find(Role.class, "admin"));
                return null;
            }
        });
        mvc.perform(get("/api/roles").session(admin)).andExpect(status().isForbidden());
        mvc.perform(get("/api/auth/me").session(admin)).andExpect(status().isForbidden());
        mvc.perform(post("/api/auth/logout").session(admin)).andExpect(status().isNoContent());
        MockHttpSession staff = loginSession("dual", LoginMode.STAFF);
        mvc.perform(get("/api/auth/me").session(staff))
            .andExpect(status().isOk()).andExpect(jsonPath("$.loginMode").value("STAFF"));
    }

    // 旧版缺少入口的会话及非法入口属性不能访问受保护接口。
    // Legacy sessions missing an entrance and malformed entrance attributes cannot access protected endpoints.
    @Test
    void incompleteOrInvalidSessionModesRequireLogin() throws Exception {
        MockHttpSession legacy = new MockHttpSession();
        legacy.setAttribute(SessionCurrentEmployeeProvider.EMPLOYEE_ID_ATTRIBUTE, staffId);
        mvc.perform(get("/api/auth/me").session(legacy)).andExpect(status().isUnauthorized());
        assertTrue(legacy.isInvalid());
        // 无效会话已被销毁，另建一个会话测试错误的入口类型。
        // The invalid session has been destroyed; use another session to test a malformed entrance type.
        MockHttpSession malformed = new MockHttpSession();
        malformed.setAttribute(SessionCurrentEmployeeProvider.EMPLOYEE_ID_ATTRIBUTE, staffId);
        malformed.setAttribute(SessionCurrentEmployeeProvider.LOGIN_MODE_ATTRIBUTE, "ADMIN");
        mvc.perform(get("/api/auth/me").session(malformed)).andExpect(status().isUnauthorized());
        assertTrue(malformed.isInvalid());
        mvc.perform(get("/api/auth/me")).andExpect(status().isUnauthorized());
    }

    // 从指定真实登录会话提交课程申请。
    // Submit a course application using the specified real login session.
    // 当前密码错误时拒绝修改，保留会话和原凭证，不泄露密码。
    // Reject an incorrect current password while retaining the session and original credentials without leaking passwords.
    @Test
    void wrongCurrentPasswordCannotChangeCredentials() throws Exception {
        MockHttpSession session = loginSession("staff");
        mvc.perform(post("/api/auth/change-password").session(session).contentType(MediaType.APPLICATION_JSON)
            .content(passwordChange("Incorrect123!", "ChangedPassword123!", "ChangedPassword123!")))
            .andExpect(status().isBadRequest()).andExpect(jsonPath("$.message").value("Current password is incorrect."))
            .andExpect(content().string(not(containsString("Incorrect123!"))))
            .andExpect(content().string(not(containsString("ChangedPassword123!"))));
        assertFalse(session.isInvalid());
        mvc.perform(get("/api/auth/me").session(session)).andExpect(status().isOk());
        assertTrue(authService.verifyCredentials("staff", TEST_PASSWORD, LoginMode.STAFF).isPresent());
        assertTrue(authService.verifyCredentials("staff", "ChangedPassword123!", LoginMode.STAFF).isEmpty());
    }

    // 成功后仅当前会话失效，新密码的空格被保留，其他员工密码不变。
    // Invalidate the current session on success, preserve spaces in the new password and leave other employees unchanged.
    @Test
    void passwordChangeStoresHashAndRequiresNewLogin() throws Exception {
        MockHttpSession session = loginSession("staff");
        String replacement = "  ChangedPassword123!  ";
        mvc.perform(post("/api/auth/change-password").session(session).contentType(MediaType.APPLICATION_JSON)
            .content(passwordChange(TEST_PASSWORD, replacement, replacement)))
            .andExpect(status().isNoContent()).andExpect(header().string("Cache-Control", containsString("no-store")))
            .andExpect(content().string(""));
        assertTrue(session.isInvalid());
        mvc.perform(get("/api/auth/me")).andExpect(status().isUnauthorized());
        assertTrue(authService.verifyCredentials("staff", TEST_PASSWORD, LoginMode.STAFF).isEmpty());
        assertTrue(authService.verifyCredentials("staff", replacement.trim(), LoginMode.STAFF).isEmpty());
        assertTrue(authService.verifyCredentials("staff", replacement, LoginMode.STAFF).isPresent());
        assertTrue(authService.verifyCredentials("manager", TEST_PASSWORD, LoginMode.STAFF).isPresent());
        new TransactionTemplate(transactions).execute(new TransactionCallback<Void>() {
            // 数据库存储新 BCrypt 哈希，不保存任何明文密码。
            // Store the new BCrypt hash in the database rather than either plaintext password.
            @Override public Void doInTransaction(TransactionStatus status) {
                String stored = em.find(Employee.class, staffId).getPasswordHash();
                assertNotEquals(replacement, stored); assertNotEquals(passwordHash, stored);
                assertTrue(passwordEncoder.matches(replacement, stored)); return null;
            }
        });
        mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON).content(credentials("staff", replacement)))
            .andExpect(status().isOk());
    }

    // 后端独立验证确认密码、相同密码、空白和 UTF-8 字节上限，不依赖前端。
    // Independently check confirmation, unchanged passwords, blank input and UTF-8 limits without relying on the frontend.
    @Test
    void passwordChangeValidatesAllInputsAndRequiresLogin() throws Exception {
        mvc.perform(post("/api/auth/change-password").contentType(MediaType.APPLICATION_JSON)
            .content(passwordChange(TEST_PASSWORD, "ChangedPassword123!", "ChangedPassword123!")))
            .andExpect(status().isUnauthorized());
        MockHttpSession session = loginSession("staff");
        List<String> invalid = List.of(
            passwordChange(TEST_PASSWORD, "ChangedPassword123!", "Mismatch123!"),
            passwordChange(TEST_PASSWORD, TEST_PASSWORD, TEST_PASSWORD),
            passwordChange(TEST_PASSWORD, "   ", "   "),
            passwordChange(TEST_PASSWORD, "密".repeat(25), "密".repeat(25)));
        for (String body : invalid) {
            mvc.perform(post("/api/auth/change-password").session(session).contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isBadRequest());
            assertFalse(session.isInvalid());
        }
        assertTrue(authService.verifyCredentials("staff", TEST_PASSWORD, LoginMode.STAFF).isPresent());
        assertEquals("ChangePasswordRequest[passwords=REDACTED]",
            new sg.edu.nus.iss.cats.dto.request.ChangePasswordRequest(TEST_PASSWORD, "Secret", "Secret").toString());
    }

    // Admin 入口使用相同的本人密码流程，不修改角色或用户名。
    // The Admin entrance uses the same own-password workflow without changing roles or usernames.
    @Test
    void adminCanChangeOwnPassword() throws Exception {
        MockHttpSession session = loginSession("admin");
        mvc.perform(post("/api/auth/change-password").session(session).contentType(MediaType.APPLICATION_JSON)
            .content(passwordChange(TEST_PASSWORD, "AdminChanged123!", "AdminChanged123!"))).andExpect(status().isNoContent());
        assertTrue(session.isInvalid());
        assertTrue(authService.verifyCredentials("admin", "AdminChanged123!", LoginMode.ADMIN).isPresent());
    }

    // 使用固定测试密码构建请求，不打印请求正文。
    // Build requests using fixed test passwords without printing request bodies.
    private String passwordChange(String current, String replacement, String confirmation) {
        return """
            {"currentPassword":"%s","newPassword":"%s","confirmPassword":"%s"}
            """.formatted(current, replacement, confirmation);
    }

    // 停用不删除申请及预占余额；旧会话失效，重新登录也被拒绝。
    // Deactivation retains applications and reserved balances, invalidates old sessions and rejects fresh sign-in.
    @Test
    void deactivationPreservesHistoryAndRejectsExistingAndNewSessions() throws Exception {
        MockHttpSession staff = loginSession("staff");
        MockHttpSession another = loginSession("staff");
        MvcResult application = submitApplication(staff);
        long applicationId = number(application, "$.applicationId");
        MockHttpSession admin = loginSession("admin");
        mvc.perform(get("/api/employees/" + staffId).session(admin))
            .andExpect(status().isOk()).andExpect(jsonPath("$.isActive").value(true));
        mvc.perform(post("/api/employees/" + staffId + "/deactivate").session(admin)).andExpect(status().isNoContent());
        mvc.perform(post("/api/employees/" + staffId + "/deactivate").session(admin)).andExpect(status().isNoContent());
        mvc.perform(get("/api/employees/" + staffId).session(admin))
            .andExpect(status().isOk()).andExpect(jsonPath("$.isActive").value(false));
        mvc.perform(get("/api/course-applications/" + applicationId).session(admin)).andExpect(status().isOk());
        new TransactionTemplate(transactions).execute(new TransactionCallback<Void>() {
            // 核实没有删除角色、申请、余额，也没有自动退回预占资金。
            // Verify roles, applications and balances remain without silently refunding reservations.
            @Override public Void doInTransaction(TransactionStatus status) {
                assertFalse(em.find(Employee.class, staffId).getIsActive());
                assertFalse(em.find(Employee.class, staffId).getRoles().isEmpty());
                assertNotNull(em.find(CourseApplication.class, applicationId));
                assertEquals(0, em.find(EmployeeTrainingBalance.class, staffId).getRemainingBalance().compareTo(new BigDecimal("900")));
                return null;
            }
        });
        mvc.perform(get("/api/auth/me").session(staff)).andExpect(status().isUnauthorized());
        assertTrue(staff.isInvalid());
        mvc.perform(get("/api/employees/me").session(another)).andExpect(status().isUnauthorized());
        assertTrue(another.isInvalid());
        mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
            .content(credentials("staff", TEST_PASSWORD))).andExpect(status().isForbidden())
            .andExpect(jsonPath("$.message").value("Your account is inactive. Please contact your administrator."));
    }

    // 两个入口使用同一停用状态，不能从 Admin 或 Staff 入口绕过。
    // Both entrances share activation state, preventing bypass through either Admin or Staff.
    @Test
    void inactiveDualRoleCannotUseEitherEntranceOrChangePassword() throws Exception {
        MockHttpSession staff = loginSession("dual", LoginMode.STAFF);
        MockHttpSession adminEntrance = loginSession("dual", LoginMode.ADMIN);
        MockHttpSession oldLogin = loginSession("dual", LoginMode.STAFF);
        MockHttpSession admin = loginSession("admin");
        mvc.perform(post("/api/employees/" + dualId + "/deactivate").session(admin)).andExpect(status().isNoContent());
        mvc.perform(post("/api/auth/change-password").session(staff).contentType(MediaType.APPLICATION_JSON)
            .content(passwordChange(TEST_PASSWORD, "ChangedPassword123!", "ChangedPassword123!"))).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/employees").session(adminEntrance)).andExpect(status().isUnauthorized());
        assertTrue(staff.isInvalid()); assertTrue(adminEntrance.isInvalid());
        for (LoginMode mode : LoginMode.values()) {
            MvcResult denied = mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                .content(credentials("dual", TEST_PASSWORD, mode))).andExpect(status().isForbidden())
                .andExpect(jsonPath("$.message").value("Your account is inactive. Please contact your administrator."))
                .andReturn();
            assertNull(denied.getRequest().getSession(false));
            // 停用账号输错密码时仍返回凭证错误，不创建新会话。
            // Wrong passwords for inactive accounts still return a credential error without creating a session.
            MvcResult incorrect = mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                .content(credentials("dual", "IncorrectPassword123!", mode))).andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.message").value("Invalid username or password")).andReturn();
            assertNull(incorrect.getRequest().getSession(false));
        }
        mvc.perform(post("/api/auth/login").session(oldLogin).contentType(MediaType.APPLICATION_JSON)
            .content(credentials("dual", TEST_PASSWORD))).andExpect(status().isForbidden())
            .andExpect(jsonPath("$.message").value("Your account is inactive. Please contact your administrator."));
        assertTrue(oldLogin.isInvalid());
    }

    // 限定 Admin 入口，防止自停用；经理转移在职下属后才可停用。
    // Require Admin entrance, prevent self-deactivation and require reassignment before deactivating managers.
    @Test
    void deactivationRequiresAdminAndReassignment() throws Exception {
        mvc.perform(post("/api/employees/" + staffId + "/deactivate")).andExpect(status().isUnauthorized());
        mvc.perform(post("/api/employees/" + staffId + "/deactivate").session(loginSession("manager")))
            .andExpect(status().isForbidden());
        mvc.perform(post("/api/employees/" + staffId + "/deactivate").session(loginSession("dual", LoginMode.STAFF)))
            .andExpect(status().isForbidden());
        MockHttpSession admin = loginSession("admin");
        mvc.perform(post("/api/employees/" + adminId + "/deactivate").session(admin)).andExpect(status().isConflict());
        mvc.perform(post("/api/employees/" + managerId + "/deactivate").session(admin)).andExpect(status().isConflict());
        mvc.perform(post("/api/employees/999999/deactivate").session(admin)).andExpect(status().isNotFound());
        for (Long id : List.of(staffId, dualId)) {
            mvc.perform(put("/api/employees/" + id + "/reporting-manager").session(admin)
                .contentType(MediaType.APPLICATION_JSON).content("{\"reportingManagerId\":null}"))
                .andExpect(status().isNoContent());
        }
        mvc.perform(post("/api/employees/" + managerId + "/deactivate").session(admin)).andExpect(status().isNoContent());
        mvc.perform(put("/api/employees/" + staffId + "/reporting-manager").session(admin)
            .contentType(MediaType.APPLICATION_JSON).content("{\"reportingManagerId\":" + managerId + "}"))
            .andExpect(status().isBadRequest());
    }

    private MvcResult submitApplication(MockHttpSession session) throws Exception {
        return mvc.perform(post("/api/course-applications").session(session).contentType(MediaType.APPLICATION_JSON)
            .content("{\"batchId\":" + batchId + ",\"justification\":\"Relevant training\"}"))
            .andExpect(status().isCreated()).andReturn();
    }

    // 从响应中读取数值 ID 或版本。
    // Read a numeric ID or version from a response.
    private long number(MvcResult result, String path) throws Exception {
        Number value = JsonPath.read(result.getResponse().getContentAsString(), path);
        return value.longValue();
    }

    // 使用当前版本构造审批请求，避免把并发冲突误认为权限拒绝。
    // Build a review request with the current version so concurrency conflicts cannot masquerade as authorization failures.
    private String reviewBody(MvcResult application) throws Exception {
        return "{\"reviewComment\":\"Relevant training\",\"expectedVersion\":" + number(application, "$.version") + "}";
    }

    // 为已有基础测试选择账号对应的入口；经理与普通员工都选择 Staff。
    // Select an entrance for existing fixtures; managers and ordinary staff both use Staff.
    private MockHttpSession loginSession(String username) throws Exception {
        LoginMode mode = "admin".equals(username) ? LoginMode.ADMIN : LoginMode.STAFF;
        return loginSession(username, mode);
    }

    // 通过真实登录接口取得指定入口的会话。
    // Obtain a session for the requested entrance through the real login endpoint.
    private MockHttpSession loginSession(String username, LoginMode mode) throws Exception {
        MvcResult result = mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
            .content(credentials(username, TEST_PASSWORD, mode))).andExpect(status().isOk()).andReturn();
        return (MockHttpSession) result.getRequest().getSession(false);
    }

    // 基础测试默认使用 Staff 入口。
    // Use the Staff entrance by default in basic tests.
    private String credentials(String username, String password) {
        return credentials(username, password, LoginMode.STAFF);
    }

    // 仅为受控测试字符串生成 JSON，不用于生产输入序列化。
    // Build JSON only for controlled test strings, not production input serialization.
    private String credentials(String username, String password, LoginMode mode) {
        return "{\"username\":\"" + username + "\",\"password\":\"" + password + "\",\"loginMode\":\"" + mode + "\"}";
    }

    // 向随机端口上的测试应用发送带超时限制的 HTTP 请求。
    // Send an HTTP request with a timeout to the test application's random port.
    private HttpResponse<String> send(HttpClient client, String method, String path, String body) throws Exception {
        HttpRequest.Builder request = HttpRequest.newBuilder(URI.create("http://localhost:" + port + path))
                .timeout(Duration.ofSeconds(5));
        if ("POST".equals(method)) {
            request.header("Content-Type", "application/json").POST(HttpRequest.BodyPublishers.ofString(body));
        } else {
            request.GET();
        }
        return client.send(request.build(), HttpResponse.BodyHandlers.ofString());
    }
}
