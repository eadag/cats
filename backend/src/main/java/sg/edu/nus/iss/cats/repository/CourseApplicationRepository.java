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
    boolean existsByCourseBatch_BatchId(Long batchId);
    boolean existsByCourseBatch_Course_CourseId(Long courseId);
    List<CourseApplication> findByCourseBatch_BatchIdOrderByTrainingBalance_EmployeeIdAsc(Long batchId);

    // A locking read observes committed reservations after waiting for the balance lock.
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select a from CourseApplication a where a.trainingBalance.employeeId = :employeeId and a.applicationStatus in :statuses")
    List<CourseApplication> findActiveForUpdate(@Param("employeeId") Long employeeId,
            @Param("statuses") Collection<ApplicationStatus> statuses);

}
