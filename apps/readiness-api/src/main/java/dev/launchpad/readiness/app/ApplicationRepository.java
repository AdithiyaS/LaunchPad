package dev.launchpad.readiness.app;

import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ApplicationRepository extends JpaRepository<ApplicationRecord, Long> {

    Optional<ApplicationRecord> findByName(String name);

    List<ApplicationRecord> findAllByOrderByNameAsc();
}
