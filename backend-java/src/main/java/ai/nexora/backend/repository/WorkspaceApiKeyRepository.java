package ai.nexora.backend.repository;

import ai.nexora.backend.domain.WorkspaceApiKeyEntity;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface WorkspaceApiKeyRepository extends JpaRepository<WorkspaceApiKeyEntity, UUID> {
    List<WorkspaceApiKeyEntity> findByWorkspaceIdOrderByCreatedAtDesc(UUID workspaceId);
    Optional<WorkspaceApiKeyEntity> findByKeyHash(String keyHash);
}
