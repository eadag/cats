package sg.edu.nus.iss.cats.repository;

import org.springframework.data.jpa.repository.JpaRepository;

import sg.edu.nus.iss.cats.entity.Role;


public interface RoleRepository extends JpaRepository<Role, String> {
}
