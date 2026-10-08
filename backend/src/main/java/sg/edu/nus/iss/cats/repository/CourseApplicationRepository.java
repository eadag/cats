package sg.edu.nus.iss.cats.repository;

import org.springframework.data.jpa.repository.Lock;
import jakarta.persistence.LockModeType;
import java.util.Optional;

import java.util.Collection;
import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import sg.edu.nus.iss.cats.entity.CourseApplication;
import sg.edu.nus.iss.cats.enums.ApplicationStatus;


public interface CourseApplicationRepository extends JpaRepository<CourseApplication, Long> {
    // 累计本人所有年份的完成奖励，包含现已停用的课程；空结果返回零。
    // Sum personal completed rewards across all years, including inactive courses; return zero for no records.
    @Query("select coalesce(sum(a.earnedLightning), 0) from CourseApplication a "
        + "where a.trainingBalance.employeeId = :employeeId and a.applicationStatus = 'COMPLETED'")
    long sumEarnedLightning(@Param("employeeId") Long employeeId);

    // 一次汇总所有启用课程的已完成评价，未评价与其他状态不计入平均值。
    // Aggregate completed reviews for all active courses once, excluding unrated and non-completed records.
    @Query("select a.courseBatch.course.courseId as courseId, avg(a.satisfactionRating) as averageRating, count(a) as ratingCount "
        + "from CourseApplication a where a.applicationStatus = 'COMPLETED' "
        + "and a.satisfactionRating between 1 and 5 and a.courseBatch.course.isActive = true "
        + "group by a.courseBatch.course.courseId")
    List<RatingSummary> summarizeRatings();

    // 只读取已完成且有有效评分的申请，按完成时间和主键倒序稳定分页。
    // Read only completed, validly rated applications with stable newest-first pagination.
    @Query(value = """
        select a.trainingBalance.employee.fullName as employeeName, a.satisfactionRating as rating,
               a.experienceComment as feedback, a.completedAt as completedAt
        from CourseApplication a
        where a.courseBatch.course.courseId = :courseId
          and a.applicationStatus = sg.edu.nus.iss.cats.enums.ApplicationStatus.COMPLETED
          and a.satisfactionRating between 1 and 5
        order by a.completedAt desc, a.applicationId desc
        """, countQuery = """
        select count(a) from CourseApplication a
        where a.courseBatch.course.courseId = :courseId
          and a.applicationStatus = sg.edu.nus.iss.cats.enums.ApplicationStatus.COMPLETED
          and a.satisfactionRating between 1 and 5
        """)
    org.springframework.data.domain.Page<CourseReviewView> findCourseReviews(
        @Param("courseId") Long courseId, org.springframework.data.domain.Pageable pageable);

    // 投影避免读取完整员工和申请对象。
    // Project display fields instead of loading full employee and application entities.
    interface CourseReviewView {
        String getEmployeeName();
        Integer getRating();
        String getFeedback();
        java.time.LocalDateTime getCompletedAt();
    }

    interface RatingSummary {
        Long getCourseId();
        Double getAverageRating();
        Long getRatingCount();
    }


   
    List<CourseApplication> findByTrainingBalance_EmployeeIdOrderBySubmittedAtDesc(Long employeeId);

    @Query("""
            select a from CourseApplication a
            where a.trainingBalance.employee.reportingManager.employeeId = :managerId
              and a.applicationStatus in :statuses
            order by a.submittedAt asc, a.applicationId asc
            """)
    List<CourseApplication> findForManager(@Param("managerId") Long managerId,
            @Param("statuses") Collection<ApplicationStatus> statuses);

    
    // Lock the record while checking and applying a business change.
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select e from CourseApplication e where e.applicationId = :id")
    Optional<CourseApplication> findForUpdate(@Param("id") Long id);

    boolean existsByCourseBatch_BatchIdAndApplicationStatusIn(Long batchId, Collection<ApplicationStatus> statuses);
    // 待审批、已批准及已完成申请占名额；拒绝、撤回和取消不占名额。
    // Pending, approved and completed applications occupy seats; rejected, withdrawn and cancelled ones do not.
    @Query("select count(a) from CourseApplication a where a.courseBatch.batchId = :batchId "
            + "and a.applicationStatus in ('APPLIED', 'UPDATED', 'APPROVED', 'COMPLETED')")
    long countOccupiedSeats(@Param("batchId") Long batchId);

    boolean existsByCourseBatch_BatchId(Long batchId);
    boolean existsByCourseBatch_Course_CourseId(Long courseId);
    List<CourseApplication> findByCourseBatch_BatchIdOrderByTrainingBalance_EmployeeIdAsc(Long batchId);

    // A locking read observes committed reservations after waiting for the balance lock.
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select a from CourseApplication a where a.trainingBalance.employeeId = :employeeId and a.applicationStatus in :statuses")
    List<CourseApplication> findActiveForUpdate(@Param("employeeId") Long employeeId,
            @Param("statuses") Collection<ApplicationStatus> statuses);

}
