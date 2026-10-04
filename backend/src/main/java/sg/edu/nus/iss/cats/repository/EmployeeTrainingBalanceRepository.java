package sg.edu.nus.iss.cats.repository;

import org.springframework.data.jpa.repository.Lock;
import jakarta.persistence.LockModeType;

import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;

import sg.edu.nus.iss.cats.entity.EmployeeTrainingBalance;


public interface EmployeeTrainingBalanceRepository extends JpaRepository<EmployeeTrainingBalance, Long> {

    // Lock the record while checking and applying a business change.
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select e from EmployeeTrainingBalance e where e.employeeId = :id")
    Optional<EmployeeTrainingBalance> findForUpdate(@Param("id") Long id);

}
