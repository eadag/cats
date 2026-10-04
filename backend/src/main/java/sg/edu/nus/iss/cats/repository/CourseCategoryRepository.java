package sg.edu.nus.iss.cats.repository;

import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;

import sg.edu.nus.iss.cats.entity.CourseCategory;
import sg.edu.nus.iss.cats.enums.CourseCategoryName;


public interface CourseCategoryRepository extends JpaRepository<CourseCategory, Long> {

    Optional<CourseCategory> findByCategoryCode(String categoryCode);

    Optional<CourseCategory> findByCategoryName(CourseCategoryName categoryName);
}
