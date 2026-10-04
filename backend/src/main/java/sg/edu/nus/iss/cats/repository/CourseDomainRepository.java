package sg.edu.nus.iss.cats.repository;

import java.util.List;
import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;

import sg.edu.nus.iss.cats.entity.CourseDomain;
import sg.edu.nus.iss.cats.enums.CourseDomainName;


public interface CourseDomainRepository extends JpaRepository<CourseDomain, Long> {

    List<CourseDomain> findByIsActiveTrue();

    Optional<CourseDomain> findByDomainCode(String domainCode);

    Optional<CourseDomain> findByDomainName(CourseDomainName domainName);
}
