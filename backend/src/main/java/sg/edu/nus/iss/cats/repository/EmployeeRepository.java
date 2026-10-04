package sg.edu.nus.iss.cats.repository;

import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.EntityGraph;
import jakarta.persistence.LockModeType;

import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;

import sg.edu.nus.iss.cats.entity.Employee;


public interface EmployeeRepository extends JpaRepository<Employee, Long> {

    // 为身份资料读取预加载角色，避免 Web 映射在事务结束后触发懒加载。
    // Fetch roles for identity reads so web mapping does not trigger lazy loading after the transaction.
    @EntityGraph(attributePaths = "roles")
    Optional<Employee> findByUsername(String username);

    // 显式查询并加载角色；即使员工已由汇报关系锁查询载入缓存，也能准备好完整响应。
    // Explicitly fetch roles even when a hierarchy lock has already placed the employee in the persistence context.
    @Override
    @Query("select distinct e from Employee e left join fetch e.roles where e.employeeId = :id")
    Optional<Employee> findById(@Param("id") Long id);

    // 管理员列表一次读取员工及角色，避免逐个加载角色集合。
    // Fetch employees and roles for admin lists without loading each role collection separately.
    @Override
    @EntityGraph(attributePaths = "roles")
    List<Employee> findAll();

    boolean existsByUsername(String username);

    // 读取直属员工及其角色，供团队页面转换 DTO。
    // Fetch direct reports and their roles for team response DTOs.
    @EntityGraph(attributePaths = "roles")
    List<Employee> findByReportingManager_EmployeeId(Long managerId);
    // Lock the record while checking and applying a business change.
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select e from Employee e where e.employeeId = :id")
    Optional<Employee> findForUpdate(@Param("id") Long id);

    // Serialize hierarchy edits so concurrent changes cannot create a cycle.
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select e from Employee e order by e.employeeId")
    List<Employee> lockHierarchy();

}
