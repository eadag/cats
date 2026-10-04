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
class BasicAuthIntegrationTests {
    private static final String TEST_PASSWORD = "CatsExample123!";
    @Autowired MockMvc mvc;
    @Autowired PasswordEncoder passwordEncoder;
    @Autowired AuthService authService;
    @Autowired CurrentEmployeeProvider currentEmployee;
    @Autowired PlatformTransactionManager transactions;
    @PersistenceContext EntityManager em;
    @LocalServerPort int port;
    Long staffId, adminId;
    String passwordHash;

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
                Role staffRole = new Role("staff", "Staff"), adminRole = new Role("admin", "Admin");
                em.persist(staffRole); em.persist(adminRole);
                Designation designation = new Designation("Professional", new BigDecimal("1000"), new BigDecimal("10"));
                em.persist(designation);
                Employee staff = new Employee("staff", passwordHash, "Staff Example", "staff@example.com", "Developer", null, designation);
                staff.addRole(staffRole); em.persist(staff); staffId = staff.getEmployeeId();
                Employee admin = new Employee("admin", passwordHash, "Admin Example", "admin@example.com", "Administrator", null, designation);
                admin.addRole(adminRole); em.persist(admin); adminId = admin.getEmployeeId();
                return null;
            }
        });
    }

    // 正确凭证建立新会话；新会话只保存员工 ID，并能查询当前员工资料。
    // Valid credentials establish a fresh session containing only an employee ID and allow current-profile reads.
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
        assertEquals(1, java.util.Collections.list(session.getAttributeNames()).size());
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
        assertEquals("LoginRequest[password=REDACTED]", new LoginRequest("staff", TEST_PASSWORD).toString());
    }

    // 密码空格具有意义；超过 BCrypt 字节上限的输入失败，不会被截断后接受。
    // Password whitespace matters, and input beyond BCrypt's byte limit is rejected rather than truncated.
    @Test
    void verificationPreservesPasswordAndRejectsOversizedInput() throws Exception {
        assertTrue(authService.verifyCredentials(null, TEST_PASSWORD).isEmpty());
        assertTrue(authService.verifyCredentials("staff", null).isEmpty());
        assertTrue(authService.verifyCredentials("staff", " " + TEST_PASSWORD + " ").isEmpty());
        assertTrue(authService.verifyCredentials("staff", "x".repeat(73)).isEmpty());
        mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON).content(credentials("staff", "密".repeat(25))))
            .andExpect(status().isUnauthorized()).andExpect(jsonPath("$.valid").value(false));
        assertEquals(staffId, authService.verifyCredentials("staff", TEST_PASSWORD).orElseThrow());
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

    // 登录仅确定员工身份，现有的管理员权限判断仍使用数据库中的真实角色。
    // Login identifies the employee while existing admin checks still use actual database roles.
    @Test
    void staffCannotGainAdminPermissionsThroughLoginInput() throws Exception {
        String json = "{\"username\":\"staff\",\"password\":\"" + TEST_PASSWORD + "\",\"employeeId\":" + adminId + ",\"roles\":[\"ADMIN\"]}";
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

    // 切换账号成功后废弃旧会话，并把新会话绑定到新账号。
    // A successful account switch invalidates the old session and binds the new session to the new account.
    @Test
    void successfulAccountSwitchReplacesPreviousIdentity() throws Exception {
        MockHttpSession staff = loginSession("staff");
        MvcResult switched = mvc.perform(post("/api/auth/login").session(staff).contentType(MediaType.APPLICATION_JSON)
            .content(credentials("admin", TEST_PASSWORD))).andExpect(status().isOk()).andReturn();
        MockHttpSession admin = (MockHttpSession) switched.getRequest().getSession(false);
        assertTrue(staff.isInvalid());
        mvc.perform(get("/api/employees/me").session(admin))
            .andExpect(status().isOk()).andExpect(jsonPath("$.employeeId").value(adminId.intValue()));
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

    // 通过登录接口取得 MockMvc 后续请求所用的会话。
    // Obtain a session from the login endpoint for subsequent MockMvc requests.
    private MockHttpSession loginSession(String username) throws Exception {
        MvcResult result = mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
            .content(credentials(username, TEST_PASSWORD))).andExpect(status().isOk()).andReturn();
        return (MockHttpSession) result.getRequest().getSession(false);
    }

    // 仅为受控测试字符串生成请求 JSON，不用于生产输入序列化。
    // Build JSON only for controlled test strings, not production input serialization.
    private String credentials(String username, String password) {
        return "{\"username\":\"" + username + "\",\"password\":\"" + password + "\"}";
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
