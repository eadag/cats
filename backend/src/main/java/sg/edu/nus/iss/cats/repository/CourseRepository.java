package sg.edu.nus.iss.cats.repository;

import org.springframework.data.jpa.repository.Lock;
import jakarta.persistence.LockModeType;

import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import java.util.Optional;

import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;

import sg.edu.nus.iss.cats.entity.Course;


public interface CourseRepository extends JpaRepository<Course, Long> {

    List<Course> findByIsActiveTrue();

    List<Course> findByCourseCategory_CategoryIdAndIsActiveTrue(Long categoryId);

    List<Course> findByCourseDomain_DomainIdAndIsActiveTrue(Long domainId);


    List<Course> findByCourseNameContainingIgnoreCaseAndIsActiveTrue(String keyword);
    // Lock the record while checking and applying a business change.
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select e from Course e where e.courseId = :id")
    Optional<Course> findForUpdate(@Param("id") Long id);

}
