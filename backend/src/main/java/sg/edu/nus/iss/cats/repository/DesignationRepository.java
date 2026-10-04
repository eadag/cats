package sg.edu.nus.iss.cats.repository;

import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;

import sg.edu.nus.iss.cats.entity.Designation;


public interface DesignationRepository extends JpaRepository<Designation, Long> {

    Optional<Designation> findByDesignationName(String designationName);

    boolean existsByDesignationName(String designationName);
}
