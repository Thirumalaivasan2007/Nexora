package ai.nexora.backend.repository;

import ai.nexora.backend.domain.WorkflowEntity;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface WorkflowRepository extends JpaRepository<WorkflowEntity, UUID> {
    List<WorkflowEntity> findTop20ByWorkspaceIdOrderByCreatedAtDesc(UUID workspaceId);
}
