package ai.nexora.backend.repository;

import ai.nexora.backend.domain.BackgroundJobEntity;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface BackgroundJobRepository extends JpaRepository<BackgroundJobEntity, UUID> {
    List<BackgroundJobEntity> findTop30ByWorkspaceIdOrderByCreatedAtDesc(UUID workspaceId);
}
