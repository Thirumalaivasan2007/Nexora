package ai.nexora.backend.repository;

import ai.nexora.backend.domain.WorkspaceProjectEntity;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface WorkspaceProjectRepository extends JpaRepository<WorkspaceProjectEntity, UUID> {
    List<WorkspaceProjectEntity> findByWorkspaceIdOrderByCreatedAtDesc(UUID workspaceId);
}
