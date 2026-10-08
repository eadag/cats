package sg.edu.nus.iss.cats.service.impl;

import java.util.List;
import java.math.BigDecimal;
import sg.edu.nus.iss.cats.entity.CourseBatch;
import sg.edu.nus.iss.cats.enums.CourseCategoryName;
import sg.edu.nus.iss.cats.repository.CourseBatchRepository;
import java.util.Optional;
import sg.edu.nus.iss.cats.service.support.ServiceAccess;
import sg.edu.nus.iss.cats.service.support.ServiceChecks;
import sg.edu.nus.iss.cats.repository.CourseApplicationRepository;
import sg.edu.nus.iss.cats.enums.CourseDomainName;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.annotation.Isolation;

import jakarta.persistence.EntityNotFoundException;
import sg.edu.nus.iss.cats.entity.Course;
import sg.edu.nus.iss.cats.entity.CourseCategory;
import sg.edu.nus.iss.cats.entity.CourseDomain;
import sg.edu.nus.iss.cats.entity.TrainingProvider;
import sg.edu.nus.iss.cats.repository.CourseCategoryRepository;
import sg.edu.nus.iss.cats.repository.CourseDomainRepository;
import sg.edu.nus.iss.cats.repository.CourseRepository;
import sg.edu.nus.iss.cats.repository.TrainingProviderRepository;

@Service
@Transactional(readOnly = true)
public class CourseServiceImpl implements sg.edu.nus.iss.cats.service.CourseService {

    private final sg.edu.nus.iss.cats.service.calculation.TrainingDayCalculator calculator;
    private final CourseBatchRepository batches;
    private final ServiceAccess access;
    private final CourseApplicationRepository applications;
    private final CourseRepository courseRepository;
    private final CourseCategoryRepository courseCategoryRepository;
    private final CourseDomainRepository courseDomainRepository;
    private final TrainingProviderRepository trainingProviderRepository;

    // 通过构造器接收并保存所需的 Repository 或辅助组件，供课程及课程领域维护使用；依赖由 Spring 注入。
    // Receive and retain the repositories or helpers needed for course and domain maintenance; Spring supplies these dependencies.
    public CourseServiceImpl(
        CourseRepository courseRepository,
        CourseCategoryRepository courseCategoryRepository,
        CourseDomainRepository courseDomainRepository,
        TrainingProviderRepository trainingProviderRepository,
        CourseApplicationRepository applications, ServiceAccess access, CourseBatchRepository batches,
        sg.edu.nus.iss.cats.service.calculation.TrainingDayCalculator calculator
    ) {
        this.calculator = calculator;
        this.batches = batches;
        this.access = access;
        this.applications = applications;
        this.courseRepository = courseRepository;
        this.courseCategoryRepository = courseCategoryRepository;
        this.courseDomainRepository = courseDomainRepository;
        this.trainingProviderRepository = trainingProviderRepository;
    }

    // 复用现有权限和关联校验，卡片校验失败时回滚整个创建事务。
    // Reuse permission and reference checks, rolling back creation if card validation fails.
    @Override
    @Transactional
    public Course createCourse(String name, Long categoryId, Long domainId, Long providerId,
            String description, sg.edu.nus.iss.cats.enums.CourseDifficulty difficulty, BigDecimal days, BigDecimal courseFee, java.math.BigDecimal duration) {
        Course course = createCourse(name, categoryId, domainId, providerId, courseFee, duration);
        course.updatePresentation(description, difficulty, days);
        return course;
    }

    // 卡片字段与现有课程字段同时保存，继续沿用历史和类别保护。
    // Save card and existing course fields together while preserving history and category protections.
    @Override
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public Course updateCourse(Long id, String name, Long categoryId, Long domainId, Long providerId,
            String description, sg.edu.nus.iss.cats.enums.CourseDifficulty difficulty, BigDecimal days, BigDecimal courseFee, java.math.BigDecimal duration) {
        Course course = updateCourse(id, name, categoryId, domainId, providerId, courseFee, duration);
        course.updatePresentation(description, difficulty, days);
        return course;
    }

    // 沿用课程可见性检查，只返回实名反馈，不泄露员工账号或申请理由。
    // Reuse course visibility checks and return named feedback without account or justification data.
    @Override
    public sg.edu.nus.iss.cats.service.model.CourseReviewPage getCourseReviews(Long courseId, int page) {
        access.current();
        if (page < 1 || page > 1000000) throw new IllegalArgumentException("Review page must be between 1 and 1000000");
        getCourseById(courseId);
        var records = applications.findCourseReviews(courseId, org.springframework.data.domain.PageRequest.of(page - 1, 4));
        List<sg.edu.nus.iss.cats.service.model.CourseReview> items = new java.util.ArrayList<>();
        for (var record : records.getContent()) {
            items.add(new sg.edu.nus.iss.cats.service.model.CourseReview(record.getEmployeeName(), record.getRating(), record.getFeedback(), record.getCompletedAt()));
        }
        return new sg.edu.nus.iss.cats.service.model.CourseReviewPage(items, records.getTotalElements(), page, 4);
    }

    // 汇总后再四舍五入，不平均各批次的平均分，避免不同人数产生偏差。
    // Round after aggregating individual scores, not batch averages with different review counts.
    @Override
    public List<sg.edu.nus.iss.cats.service.model.CourseRating> getCourseRatings() {
        access.current();
        List<sg.edu.nus.iss.cats.service.model.CourseRating> result = new java.util.ArrayList<>();
        for (CourseApplicationRepository.RatingSummary rating : applications.summarizeRatings()) {
            BigDecimal average = BigDecimal.valueOf(rating.getAverageRating()).setScale(1, java.math.RoundingMode.HALF_UP);
            result.add(new sg.edu.nus.iss.cats.service.model.CourseRating(rating.getCourseId(), average, rating.getRatingCount()));
        }
        return result;
    }

    // 登录后查询所有已启用的课程，供课程列表展示。
    // Return all active courses for the course catalogue after requiring authentication.
    @Override
    public List<Course> getActiveCourses() {
        access.current();
        return courseRepository.findByIsActiveTrue();
    }

    // 按名称关键字搜索已启用课程，忽略大小写；关键字为空时返回全部已启用课程。
    // Search active course names case-insensitively; return all active courses when the keyword is blank.
    @Override
    public List<Course> searchActiveCourses(String keyword) {
        access.current();
        if(keyword == null || keyword.isBlank()) {
            return getActiveCourses();
        }
        return courseRepository.findByCourseNameContainingIgnoreCaseAndIsActiveTrue(keyword.strip());
    }

    // 检查课程类别存在后，查询该类别下已启用的课程。
    // Check that the category exists and return its active courses.
    @Override
    public List<Course> getActiveCoursesByCategory(Long categoryId) {
        access.current();
        requirePositiveId(categoryId, "Category ID");
        if(!courseCategoryRepository.existsById(categoryId))
        {
            throw new EntityNotFoundException("Course category not found:"+ categoryId);
        }
        return courseRepository.findByCourseCategory_CategoryIdAndIsActiveTrue(categoryId);
    }

    // 检查课程领域存在后，查询该领域下已启用的课程。
    // Check that the domain exists and return its active courses.
    @Override
    public List<Course> getActiveCoursesByDomain(Long domainId) {
        access.current();
        requirePositiveId(domainId, "Domain ID");
        if(!courseDomainRepository.existsById(domainId))
        {
            throw new EntityNotFoundException("Course domain not found:"+ domainId);
        }
        return courseRepository.findByCourseDomain_DomainIdAndIsActiveTrue(domainId);
    }

    // 登录后按 ID 查询课程；停用课程仅允许管理员查看。
    // Find a course by ID after authentication; only admins may view inactive courses.
    @Override
    public Course getCourseById(Long courseId) {
        requirePositiveId(courseId, "Course ID");
        Course course = findCourse(courseId);
        if (!Boolean.TRUE.equals(course.getIsActive()) && !access.isAdminSession())
            throw new SecurityException("Inactive courses are only available to admins");
        access.current();
        return course;
    }

    // 管理员查询全部课程，包括已启用和已停用的课程。
    // Let an admin list all courses, including active and inactive records.
    @Override
    public List<Course> getAllCourses() {
        access.admin();
        return courseRepository.findAll();
    }

    // 管理员关联已存在的类别、领域和培训机构创建课程；领域和机构必须处于启用状态。
    // Let an admin create a course with an existing category, domain and provider; the domain and provider must be active.
    @Override
    @Transactional
    public Course createCourse(String courseName, Long categoryId, Long domainId, Long providerId, BigDecimal courseFee, java.math.BigDecimal duration) {
        access.admin();
        CourseCategory category = findCategory(categoryId);
        CourseDomain domain = findDomain(domainId);
        TrainingProvider provider = findProvider(providerId);

        requireActiveDomain(domain);
        requireActiveProvider(provider);

        Course course = new Course(courseName, category, domain, provider, checkedCourseFee(category, courseFee), duration);
        return courseRepository.save(course);
        // 课程已创建并交给 Repository 保存。
        // Course successfully created and saved

    }

    // 管理员更新课程资料及关联；新换入的领域、机构须启用，有申请历史的课程不能改变类别。
    // Let an admin update course details and associations; newly selected domains and providers must be active, and application history prevents category changes.
    @Override
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public Course updateCourse(Long courseId, String courseName, Long categoryId, Long domainId, Long providerId, BigDecimal courseFee, java.math.BigDecimal duration) {
        access.admin();
        requirePositiveId(courseId, "Course ID");
        Course course = ServiceChecks.found(courseRepository.findForUpdate(courseId), "Course");
        CourseCategory category = findCategory(categoryId);
        CourseDomain domain = findDomain(domainId);
        TrainingProvider provider = findProvider(providerId);

        if(!domain.getDomainId().equals(course.getCourseDomain().getDomainId()))
        {
            requireActiveDomain(domain);
        }
        if(!provider.getProviderId().equals(course.getTrainingProvider().getProviderId()))
        {
            requireActiveProvider(provider);
        }

        BigDecimal fee = checkedCourseFee(category, courseFee);
        boolean categoryChanged = !categoryId.equals(course.getCourseCategory().getCategoryId());
        Course.validateDuration(category, duration);
        boolean durationChanged = duration.compareTo(course.getDuration()) != 0;
        boolean priceChanged = fee.compareTo(course.getCourseFee()) != 0;
        // 与报名共用批次锁，并在等待后检查最新历史，防止改价和预占发生竞争。
        // Share batch locks with submission and recheck committed history after waiting to prevent price/reservation races.
        if (categoryChanged || priceChanged || durationChanged) {
            List<CourseBatch> courseBatches = batches.findAllForCourseForUpdate(courseId);
            if (applications.existsByCourseBatch_Course_CourseId(courseId))
                throw new IllegalStateException("A course with application history cannot change its category, fee or duration");
            // 统一时长会影响全部批次；重新检查包括已关闭批次的起止日，不改动任何余额。
            // Shared duration affects every batch; recheck endpoints, including closed batches, without changing balances.
            if (durationChanged) {
                for (CourseBatch batch : courseBatches) {
                    java.time.LocalDate end = calculator.endDate(batch.getStartDate(), duration);
                    if (end.getYear() != batch.getStartDate().getYear()
                            || !calculator.isWorkingDay(batch.getStartDate()) || !calculator.isWorkingDay(end))
                        throw new IllegalArgumentException("The new duration gives a batch invalid working dates or crosses a year");
                }
            }
        }
        course.setCourseFee(fee);
        course.setCourseName(courseName);
        course.updateTrainingDefinition(category, duration);
        course.setCourseDomain(domain);
        course.setTrainingProvider(provider);

        return courseRepository.save(course);
    }

    // 内部培训固定免费；其他课程必须在课程表单中设置正金额。
    // Internal training is always free; other courses require a positive price on the course form.
    private BigDecimal checkedCourseFee(CourseCategory category, BigDecimal fee) {
        ServiceChecks.nonNegative(fee, "Course fee");
        if (category.getCategoryName() == CourseCategoryName.INTERNAL) return BigDecimal.ZERO;
        if (fee.signum() <= 0) throw new IllegalArgumentException("External courses and professional certifications require a positive fee");
        return fee;
    }

    // 管理员启用课程；先确认对应领域和培训机构均已启用。
    // Let an admin activate a course after verifying that its domain and provider are active.
    @Override
    @Transactional
    public void activateCourse(Long courseId) {
        access.admin();
        requirePositiveId(courseId, "Course ID");
        Course course = ServiceChecks.found(courseRepository.findForUpdate(courseId), "Course");

        requireActiveDomain(course.getCourseDomain());
        requireActiveProvider(course.getTrainingProvider());

        course.activate();
        courseRepository.save(course);

    }

    // 管理员停用课程，保留课程及其历史记录，不执行物理删除。
    // Let an admin deactivate a course while retaining its record and history instead of physically deleting it.
    @Override
    @Transactional
    public void deactivateCourse(Long courseId) {
        access.admin();
        requirePositiveId(courseId, "Course ID");
        Course course = ServiceChecks.found(courseRepository.findForUpdate(courseId), "Course");

        course.deactivate();
        courseRepository.save(course);
    }

    // 登录后查询所有课程类别，供页面展示和筛选使用。
    // Return all course categories to an authenticated user for display and filtering.
    @Override
    public List<CourseCategory> getAllCourseCategories() {
        access.current();
        return courseCategoryRepository.findAll();
    }

    // 管理员按固定枚举补齐分类；串行化事务和唯一约束防止重复创建，冲突时整笔回滚。
    // Initialize fixed categories as Admin; serializable isolation and unique constraints prevent duplicates and roll back conflicts.
    @Override
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public List<CourseCategory> initializeCourseCategories() {
        access.admin();
        for (sg.edu.nus.iss.cats.enums.CourseCategoryName name : sg.edu.nus.iss.cats.enums.CourseCategoryName.values()) {
            if (courseCategoryRepository.findByCategoryName(name).isPresent()) continue;
            if (courseCategoryRepository.findByCategoryCode(name.name()).isPresent()) {
                throw new IllegalStateException("Category code is already assigned: " + name.name());
            }
            courseCategoryRepository.save(new CourseCategory(name, name.name()));
        }
        return courseCategoryRepository.findAll();
    }

    // 管理员查询全部课程领域，包括已停用的领域。
    // Let an admin list every course domain, including inactive ones.
    @Override
    public List<CourseDomain> getAllCourseDomains() {
        access.admin();
        return courseDomainRepository.findAll();
    }

    // 内部复用的 ID 检查：必须非空且大于零，否则使用字段名称生成错误提示。
    // Reuse a private ID check requiring a nonnull positive value and naming the invalid field in the error.
    private void requirePositiveId(Long id, String fieldName) {
        if (id == null || id <= 0) {
            throw new IllegalArgumentException(fieldName + " must be a positive number.");
        }
    }

    // 校验类别 ID 并查询课程类别，不存在时抛出异常。
    // Validate the category ID and load the category, failing if it does not exist.
    private CourseCategory findCategory(Long categoryId) {
        requirePositiveId(categoryId, "Category ID");
        return ServiceChecks.found(courseCategoryRepository.findById(categoryId), "Course category");
    }

    // 校验领域 ID 并查询课程领域，不存在时抛出异常。
    // Validate the domain ID and load the course domain, failing if it does not exist.
    private CourseDomain findDomain(Long domainId) {
        requirePositiveId(domainId, "Domain ID");
        return ServiceChecks.found(courseDomainRepository.findById(domainId), "Course domain");
    }

    // 校验机构 ID 并查询培训机构，不存在时抛出异常。
    // Validate the provider ID and load the training provider, failing if it does not exist.
    private TrainingProvider findProvider(Long providerId) {
        requirePositiveId(providerId, "Provider ID");
        return ServiceChecks.found(trainingProviderRepository.findById(providerId), "Training provider");
    }

    // 要求课程领域处于启用状态；否则拒绝将其用于需要启用领域的操作。
    // Require an active course domain before an operation that needs an enabled domain.
    private void requireActiveDomain(CourseDomain domain) {
        if(!Boolean.TRUE.equals(domain.getIsActive()))
        {
            throw new IllegalArgumentException("Course domain must be active." + domain.getDomainId());
        }
    }

    // 要求培训机构处于启用状态；否则拒绝将其用于需要启用机构的操作。
    // Require an active training provider before an operation that needs an enabled provider.
    private void requireActiveProvider(TrainingProvider provider) {
        if(!Boolean.TRUE.equals(provider.getIsActive()))
        {
            throw new IllegalArgumentException("Training provider must be active." + provider.getProviderId());
        }
    }

    // 校验课程 ID 并查询课程实体，不存在时抛出异常。
    // Validate the course ID and load the course entity, failing if it does not exist.
    private Course findCourse(Long courseId) {
        requirePositiveId(courseId, "Course ID");
        return ServiceChecks.found(courseRepository.findById(courseId), "Course");
    }

    // 登录后查询已启用的课程领域，作为可选领域列表。
    // Return active course domains to an authenticated user as selectable catalogue options.
    @Override
    public List<CourseDomain> getActiveCourseDomains() {
        access.current();
        return courseDomainRepository.findByIsActiveTrue();
    }

    // 管理员使用固定枚举中的名称创建课程领域；检查代码和名称均未重复，默认启用。
    // Let an admin create an active domain using a fixed enum name after checking that both its code and name are unique.
    @Override
    @Transactional
    public CourseDomain createCourseDomain(String code, CourseDomainName name) {
        access.admin(); code = ServiceChecks.text(code, "Domain code", 255);
        if (name == null) throw new IllegalArgumentException("Domain name is required");
        if (courseDomainRepository.findByDomainCode(code).isPresent() || courseDomainRepository.findByDomainName(name).isPresent())
            throw new IllegalArgumentException("Domain code or name already exists");
        return courseDomainRepository.save(new CourseDomain(code, name, true));
    }

    // 管理员修改课程领域的代码和枚举名称；允许保留自身原值，但不能与其他记录重复。
    // Let an admin update a domain's code and enum name; unchanged values are allowed, but duplicates on other records are rejected.
    @Override
    @Transactional
    public CourseDomain updateCourseDomain(Long domainId, String code, CourseDomainName name) {
        access.admin(); CourseDomain domain = findDomain(domainId);
        code = ServiceChecks.text(code, "Domain code", 255);
        if (name == null) throw new IllegalArgumentException("Domain name is required");
        Optional<CourseDomain> byCode = courseDomainRepository.findByDomainCode(code);
        Optional<CourseDomain> byName = courseDomainRepository.findByDomainName(name);
        if ((byCode.isPresent() && !byCode.get().getDomainId().equals(domainId))
                || (byName.isPresent() && !byName.get().getDomainId().equals(domainId)))
            throw new IllegalArgumentException("Domain code or name already exists");
        domain.setDomainCode(code); domain.setDomainName(name);
        return courseDomainRepository.save(domain);
    }

    // 管理员启用指定课程领域，让它重新成为可选项。
    // Let an admin activate a course domain so it is selectable again.
    @Override
    @Transactional
    public void activateCourseDomain(Long domainId) { access.admin(); findDomain(domainId).activate(); }

    // 管理员停用指定课程领域，保留已有课程关联和历史数据。
    // Let an admin deactivate a course domain while retaining existing course associations and history.
    @Override
    @Transactional
    public void deactivateCourseDomain(Long domainId) { access.admin(); findDomain(domainId).deactivate(); }

}
