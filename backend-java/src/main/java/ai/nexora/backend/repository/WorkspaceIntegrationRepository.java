package ai.nexora.backend.repository;

import ai.nexora.backend.domain.WorkspaceIntegrationEntity;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface WorkspaceIntegrationRepository extends JpaRepository<WorkspaceIntegrationEntity, UUID> {
    List<WorkspaceIntegrationEntity> findByWorkspaceIdOrderByCreatedAtDesc(UUID workspaceId);
}
