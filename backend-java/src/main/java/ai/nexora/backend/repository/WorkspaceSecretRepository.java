package ai.nexora.backend.repository;

import ai.nexora.backend.domain.WorkspaceSecretEntity;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface WorkspaceSecretRepository extends JpaRepository<WorkspaceSecretEntity, UUID> {
    List<WorkspaceSecretEntity> findByWorkspaceIdOrderByCreatedAtDesc(UUID workspaceId);
    Optional<WorkspaceSecretEntity> findByWorkspaceIdAndName(UUID workspaceId, String name);
}
