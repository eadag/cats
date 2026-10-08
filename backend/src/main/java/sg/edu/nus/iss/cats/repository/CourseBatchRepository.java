package sg.edu.nus.iss.cats.repository;

import java.time.LocalDate;

import org.springframework.data.jpa.repository.Lock;
import jakarta.persistence.LockModeType;

import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import java.util.Optional;

import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;

import sg.edu.nus.iss.cats.entity.CourseBatch;
import sg.edu.nus.iss.cats.enums.CourseBatchStatus;


public interface CourseBatchRepository extends JpaRepository<CourseBatch, Long> {


    List<CourseBatch> findByCourse_CourseIdAndBatchStatusOrderByStartDateAscStartTimeAsc(
            Long courseId, CourseBatchStatus batchStatus);
    // Lock the record while checking and applying a business change.
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select e from CourseBatch e where e.batchId = :id")
    Optional<CourseBatch> findForUpdate(@Param("id") Long id);

    // 分类变更时锁住全部批次，使费用更新与分类更新在同一事务中完成。
    // Lock every batch so category and fee changes commit together in one transaction.
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select b from CourseBatch b where b.course.courseId = :courseId order by b.batchId")
    List<CourseBatch> findAllForCourseForUpdate(@Param("courseId") Long courseId);

    List<CourseBatch> findByCourse_CourseIdOrderByStartDateAscStartTimeAsc(Long courseId);
    List<CourseBatch> findByStartDateLessThanEqual(LocalDate date);

}
