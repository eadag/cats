package sg.edu.nus.iss.cats.repository;

import org.springframework.data.jpa.repository.Lock;
import jakarta.persistence.LockModeType;

import java.util.List;
import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import sg.edu.nus.iss.cats.entity.CourseFeeClaim;
import sg.edu.nus.iss.cats.enums.ClaimStatus;


public interface CourseFeeClaimRepository extends JpaRepository<CourseFeeClaim, Long> {

    // 忽略撤回历史，返回同一课程申请当前唯一的非撤回报销。
    // Ignore withdrawn history and return the application's single non-withdrawn claim.
    @Query("select c from CourseFeeClaim c where c.courseApplication.applicationId = :applicationId and c.status <> sg.edu.nus.iss.cats.enums.ClaimStatus.WITHDRAWN")
    Optional<CourseFeeClaim> findByCourseApplication_ApplicationId(@Param("applicationId") Long applicationId);


    boolean existsByCourseApplication_ApplicationId(Long applicationId);

    // 提交时排除撤回历史；父申请写锁负责串行化重复提交。
    // Exclude withdrawn history during submission; the parent application lock serializes duplicate submissions.
    boolean existsByCourseApplication_ApplicationIdAndStatusNot(Long applicationId, ClaimStatus status);

    @Query("""
            select c from CourseFeeClaim c
            where c.courseApplication.trainingBalance.employeeId = :employeeId
            order by c.submittedAt desc, c.claimId desc
            """)
    List<CourseFeeClaim> findForEmployee(@Param("employeeId") Long employeeId);

    
    @Query("""
            select c from CourseFeeClaim c
            where c.courseApplication.trainingBalance.employee.reportingManager.employeeId = :managerId
              and c.status = :status
            order by c.submittedAt asc, c.claimId asc
            """)
    List<CourseFeeClaim> findForManager(@Param("managerId") Long managerId,
            @Param("status") ClaimStatus status);
    // Lock the record while checking and applying a business change.
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select e from CourseFeeClaim e where e.claimId = :id")
    Optional<CourseFeeClaim> findForUpdate(@Param("id") Long id);

}
