package sg.edu.nus.iss.cats.service;

import java.util.List;
import sg.edu.nus.iss.cats.enums.CourseDomainName;

import sg.edu.nus.iss.cats.entity.Course;
import sg.edu.nus.iss.cats.entity.CourseCategory;
import sg.edu.nus.iss.cats.entity.CourseDomain;

public interface CourseService {
    // 登录后按四条一页读取已完成课程的实名评价。
    // Read completed-course named reviews in pages of four after authentication.
    sg.edu.nus.iss.cats.service.model.CourseReviewPage getCourseReviews(Long courseId, int page);

    // 查询已完成培训的课程满意度汇总。
    // Read course satisfaction summaries from completed training.
    List<sg.edu.nus.iss.cats.service.model.CourseRating> getCourseRatings();

    // 在一个事务中创建课程及卡片资料。
    // Create a course and its card metadata in one transaction.
    Course createCourse(String name, Long categoryId, Long domainId, Long providerId,
        String description, sg.edu.nus.iss.cats.enums.CourseDifficulty difficulty, java.math.BigDecimal days, java.math.BigDecimal courseFee, java.math.BigDecimal duration);

    // 在一个事务中更新课程及卡片资料，保留未替换的图片。
    // Update course and card metadata atomically, retaining any unreplaced image.
    Course updateCourse(Long id, String name, Long categoryId, Long domainId, Long providerId,
        String description, sg.edu.nus.iss.cats.enums.CourseDifficulty difficulty, java.math.BigDecimal days, java.math.BigDecimal courseFee, java.math.BigDecimal duration);


    // 登录后查询所有已启用的课程，供课程列表展示。
    // Return all active courses for the course catalogue after requiring authentication.
    List<Course> getActiveCourses();

    // 按名称关键字搜索已启用课程，忽略大小写；关键字为空时返回全部已启用课程。
    // Search active course names case-insensitively; return all active courses when the keyword is blank.
    List<Course> searchActiveCourses(String keyword);

    // 检查课程类别存在后，查询该类别下已启用的课程。
    // Check that the category exists and return its active courses.
    List<Course> getActiveCoursesByCategory(Long categoryId);

    // 检查课程领域存在后，查询该领域下已启用的课程。
    // Check that the domain exists and return its active courses.
    List<Course> getActiveCoursesByDomain(Long domainId);

    // 登录后按 ID 查询课程；停用课程仅允许管理员查看。
    // Find a course by ID after authentication; only admins may view inactive courses.
    Course getCourseById(Long courseId);

    // 管理员查询全部课程，包括已启用和已停用的课程。
    // Let an admin list all courses, including active and inactive records.
    List<Course> getAllCourses();

    // 管理员关联已存在的类别、领域和培训机构创建课程；领域和机构必须处于启用状态。
    // Let an admin create a course with an existing category, domain and provider; the domain and provider must be active.
    Course createCourse(
        String courseName,
        Long categoryId,
        Long domainId,
        Long providerId,
        java.math.BigDecimal courseFee,
        java.math.BigDecimal duration
    );

    // 管理员更新课程资料及关联；新换入的领域、机构须启用，有申请历史的课程不能改变类别。
    // Let an admin update course details and associations; newly selected domains and providers must be active, and application history prevents category changes.
    Course updateCourse(
        Long courseId,
        String courseName,
        Long categoryId,
        Long domainId,
        Long providerId,
        java.math.BigDecimal courseFee,
        java.math.BigDecimal duration
    );

    // 管理员启用课程；先确认对应领域和培训机构均已启用。
    // Let an admin activate a course after verifying that its domain and provider are active.
    void activateCourse(Long courseId);

    // 管理员停用课程，保留课程及其历史记录，不执行物理删除。
    // Let an admin deactivate a course while retaining its record and history instead of physically deleting it.
    void deactivateCourse(Long courseId);

    // 登录后查询所有课程类别，供页面展示和筛选使用。
    // Return all course categories to an authenticated user for display and filtering.
    List<CourseCategory> getAllCourseCategories();

    // 仅补建已有枚举中的缺失分类，不修改已存在的分类。
    // Initialize only missing categories from the existing enum without changing existing records.
    List<CourseCategory> initializeCourseCategories();

    // 管理员查询全部课程领域，包括已停用的领域。
    // Let an admin list every course domain, including inactive ones.
    List<CourseDomain> getAllCourseDomains();

    // 登录后查询已启用的课程领域，作为可选领域列表。
    // Return active course domains to an authenticated user as selectable catalogue options.
    List<CourseDomain> getActiveCourseDomains();
    // 管理员使用固定枚举中的名称创建课程领域；检查代码和名称均未重复，默认启用。
    // Let an admin create an active domain using a fixed enum name after checking that both its code and name are unique.
    CourseDomain createCourseDomain(String code, CourseDomainName name);
    // 管理员修改课程领域的代码和枚举名称；允许保留自身原值，但不能与其他记录重复。
    // Let an admin update a domain's code and enum name; unchanged values are allowed, but duplicates on other records are rejected.
    CourseDomain updateCourseDomain(Long domainId, String code, CourseDomainName name);
    // 管理员启用指定课程领域，让它重新成为可选项。
    // Let an admin activate a course domain so it is selectable again.
    void activateCourseDomain(Long domainId);
    // 管理员停用指定课程领域，保留已有课程关联和历史数据。
    // Let an admin deactivate a course domain while retaining existing course associations and history.
    void deactivateCourseDomain(Long domainId);
}
