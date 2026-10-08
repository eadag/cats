package sg.edu.nus.iss.cats.controller;

import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.net.URI;
import java.time.*;
import java.util.*;
import org.springframework.http.*;
import org.springframework.web.bind.annotation.*;
import sg.edu.nus.iss.cats.service.*;
import sg.edu.nus.iss.cats.dto.request.*;
import sg.edu.nus.iss.cats.dto.response.*;
import sg.edu.nus.iss.cats.enums.*;

// 接收 HTTP 请求，调用 Service，并返回 DTO；业务权限和事务由 Service 负责。
// Accept HTTP requests, delegate to the service and return DTOs; the service owns permissions and transactions.
@RestController
@RequestMapping("/api")
public class CourseController {
    private final CourseService service;

    // 通过构造器注入业务服务及所需的 Web 辅助组件。
    // Inject the business service and required web helpers through the constructor.
    public CourseController(CourseService service) {
        this.service = service;
    }

    // 默认列出启用课程；包含停用课程时要求管理员权限。
    // List active courses by default; including inactive courses requires admin access.
    @GetMapping("/courses")
    public List<CourseResponse> getCourses(@RequestParam(defaultValue = "false") boolean includeInactive) {
        if (includeInactive) {
            return CourseResponse.fromList(service.getAllCourses());
        }
        return CourseResponse.fromList(service.getActiveCourses());
    }

    // 仅返回匿名汇总分，不公开员工姓名或个人反馈。
    // Return aggregate ratings without exposing employee names or individual feedback.
    @GetMapping("/course-ratings")
    public List<sg.edu.nus.iss.cats.service.model.CourseRating> getCourseRatings() {
        return service.getCourseRatings();
    }

    // 使用固定四条的分页，只向已登录且可查看该课程的用户展示真实评价。
    // Use fixed four-item pages and expose genuine reviews only to authenticated course viewers.
    @GetMapping("/courses/{courseId}/reviews")
    public sg.edu.nus.iss.cats.service.model.CourseReviewPage getCourseReviews(
            @PathVariable @Positive Long courseId, @RequestParam(defaultValue = "1") int page) {
        return service.getCourseReviews(courseId, page);
    }

    // 按关键字搜索启用课程。
    // Search active courses by keyword.
    @GetMapping("/courses/search")
    public List<CourseResponse> searchCourses(@RequestParam @Size(max = 255) String keyword) {
        return CourseResponse.fromList(service.searchActiveCourses(keyword));
    }

    // 按分类查询启用课程。
    // List active courses in a category.
    @GetMapping("/courses/by-category/{categoryId}")
    public List<CourseResponse> getCoursesByCategory(@PathVariable @Positive Long categoryId) {
        return CourseResponse.fromList(service.getActiveCoursesByCategory(categoryId));
    }

    // 按领域查询启用课程。
    // List active courses in a domain.
    @GetMapping("/courses/by-domain/{domainId}")
    public List<CourseResponse> getCoursesByDomain(@PathVariable @Positive Long domainId) {
        return CourseResponse.fromList(service.getActiveCoursesByDomain(domainId));
    }

    // 查询课程详情。
    // Read course details.
    @GetMapping("/courses/{courseId}")
    public CourseResponse getCourse(@PathVariable @Positive Long courseId) {
        return CourseResponse.from(service.getCourseById(courseId));
    }

    // 管理员新增课程，关联已存在的分类、领域和机构。
    // Let an admin create a course linked to existing reference records.
    @PostMapping("/courses")
    public ResponseEntity<CourseResponse> createCourse(@Valid @RequestBody CourseRequest request) {
        CourseResponse response = CourseResponse.from(service.createCourse(request.courseName(), request.categoryId(), request.domainId(), request.providerId(), request.description(), request.difficulty(), request.standardTrainingDays(), request.courseFee(), request.duration()));
        return ResponseEntity.created(URI.create("/api/courses/" + response.courseId())).body(response);
    }

    // 管理员修改课程资料。
    // Let an admin update course details.
    @PutMapping("/courses/{courseId}")
    public CourseResponse updateCourse(@PathVariable @Positive Long courseId, @Valid @RequestBody CourseRequest request) {
        return CourseResponse.from(service.updateCourse(courseId, request.courseName(), request.categoryId(), request.domainId(), request.providerId(), request.description(), request.difficulty(), request.standardTrainingDays(), request.courseFee(), request.duration()));
    }

    // 管理员启用课程。
    // Let an admin activate a course.
    @PostMapping("/courses/{courseId}/activate")
    public ResponseEntity<Void> activateCourse(@PathVariable @Positive Long courseId) {
        service.activateCourse(courseId);
        return ResponseEntity.noContent().build();
    }

    // 管理员停用课程并保留历史。
    // Let an admin deactivate a course while retaining history.
    @PostMapping("/courses/{courseId}/deactivate")
    public ResponseEntity<Void> deactivateCourse(@PathVariable @Positive Long courseId) {
        service.deactivateCourse(courseId);
        return ResponseEntity.noContent().build();
    }

    // 查询课程分类选项。
    // List course category options.
    @GetMapping("/course-categories")
    public List<CourseCategoryResponse> getCategories() {
        return CourseCategoryResponse.fromList(service.getAllCourseCategories());
    }

    // 管理员显式补建固定分类；普通查询不会自动修改数据库。
    // Let an admin explicitly initialize fixed categories; ordinary reads never mutate the database.
    @PostMapping("/course-categories/initialize")
    public List<CourseCategoryResponse> initializeCategories() {
        return CourseCategoryResponse.fromList(service.initializeCourseCategories());
    }

    // 默认查询启用领域；管理员可包含停用领域。
    // List active domains by default; admins may include inactive domains.
    @GetMapping("/course-domains")
    public List<CourseDomainResponse> getDomains(@RequestParam(defaultValue = "false") boolean includeInactive) {
        if (includeInactive) {
            return CourseDomainResponse.fromList(service.getAllCourseDomains());
        }
        return CourseDomainResponse.fromList(service.getActiveCourseDomains());
    }

    // 管理员新增固定枚举对应的领域记录。
    // Let an admin add a domain record using a defined enum value.
    @PostMapping("/course-domains")
    public ResponseEntity<CourseDomainResponse> createDomain(@Valid @RequestBody CourseDomainRequest request) {
        CourseDomainResponse response = CourseDomainResponse.from(service.createCourseDomain(request.domainCode(), request.domainName()));
        return ResponseEntity.status(HttpStatus.CREATED).body(response);
    }

    // 管理员更新领域代码和名称。
    // Let an admin update a domain code and name.
    @PutMapping("/course-domains/{domainId}")
    public CourseDomainResponse updateDomain(@PathVariable @Positive Long domainId, @Valid @RequestBody CourseDomainRequest request) {
        return CourseDomainResponse.from(service.updateCourseDomain(domainId, request.domainCode(), request.domainName()));
    }

    // 管理员启用领域。
    // Let an admin activate a domain.
    @PostMapping("/course-domains/{domainId}/activate")
    public ResponseEntity<Void> activateDomain(@PathVariable @Positive Long domainId) {
        service.activateCourseDomain(domainId);
        return ResponseEntity.noContent().build();
    }

    // 管理员停用领域。
    // Let an admin deactivate a domain.
    @PostMapping("/course-domains/{domainId}/deactivate")
    public ResponseEntity<Void> deactivateDomain(@PathVariable @Positive Long domainId) {
        service.deactivateCourseDomain(domainId);
        return ResponseEntity.noContent().build();
    }

}
