package sg.edu.nus.iss.cats.repository;

import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;

import sg.edu.nus.iss.cats.entity.TrainingProvider;


public interface TrainingProviderRepository extends JpaRepository<TrainingProvider, Long> {

    List<TrainingProvider> findByIsActiveTrue();
}
