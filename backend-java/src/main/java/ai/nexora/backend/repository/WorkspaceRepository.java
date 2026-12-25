package ai.nexora.backend.repository;

import ai.nexora.backend.domain.WorkspaceEntity;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface WorkspaceRepository extends JpaRepository<WorkspaceEntity, UUID> {
    Optional<WorkspaceEntity> findBySlug(String slug);
}
