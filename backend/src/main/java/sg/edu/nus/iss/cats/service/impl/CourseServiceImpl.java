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
        CourseApplicationRepository applications, ServiceAccess access, CourseBatchRepository batches
    ) {
        this.batches = batches;
        this.access = access;
        this.applications = applications;
        this.courseRepository = courseRepository;
        this.courseCategoryRepository = courseCategoryRepository;
        this.courseDomainRepository = courseDomainRepository;
        this.trainingProviderRepository = trainingProviderRepository;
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
    public Course createCourse(String courseName, Long categoryId, Long domainId, Long providerId) {
        access.admin();
        CourseCategory category = findCategory(categoryId);
        CourseDomain domain = findDomain(domainId);
        TrainingProvider provider = findProvider(providerId);

        requireActiveDomain(domain);
        requireActiveProvider(provider);

        Course course = new Course(courseName, category, domain, provider);
        return courseRepository.save(course);
        // 课程已创建并交给 Repository 保存。
        // Course successfully created and saved

    }

    // 管理员更新课程资料及关联；新换入的领域、机构须启用，有申请历史的课程不能改变类别。
    // Let an admin update course details and associations; newly selected domains and providers must be active, and application history prevents category changes.
    @Override
    @Transactional(isolation = Isolation.SERIALIZABLE)
    public Course updateCourse(Long courseId, String courseName, Long categoryId, Long domainId, Long providerId) {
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

        // 先锁定批次再检查申请历史，避免报名与费用归零并发时改写预占依据。
        // Lock batches before checking history so concurrent applications cannot have their reserved fees rewritten.
        if (!categoryId.equals(course.getCourseCategory().getCategoryId())) {
            List<CourseBatch> courseBatches = batches.findAllForCourseForUpdate(courseId);
            if (applications.existsByCourseBatch_Course_CourseId(courseId))
                throw new IllegalStateException("A course with application history cannot change category");
            for (CourseBatch batch : courseBatches) {
                if (category.getCategoryName() == CourseCategoryName.INTERNAL) {
                    batch.setCourseFee(BigDecimal.ZERO);
                } else if (batch.getDuration().compareTo(new BigDecimal("0.5")) == 0) {
                    throw new IllegalStateException("Half-day batches are only allowed for internal training; update their duration before changing category");
                }
            }
            // 改回收费类别时不猜测原费用；管理员之后编辑各批次，正费用校验仍保护开放和申请操作。
            // Never invent a previous fee when switching back; Admin edits each batch and positive-fee validation still guards opening and applying.
        }
        course.setCourseName(courseName);
        course.setCourseCategory(category);
        course.setCourseDomain(domain);
        course.setTrainingProvider(provider);

        return courseRepository.save(course);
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
    @Transactional(isolation = Isolation.SERIALIZABLE)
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
