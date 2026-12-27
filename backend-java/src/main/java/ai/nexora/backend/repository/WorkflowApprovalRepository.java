package ai.nexora.backend.repository;

import ai.nexora.backend.domain.WorkflowApprovalEntity;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface WorkflowApprovalRepository extends JpaRepository<WorkflowApprovalEntity, UUID> {
    List<WorkflowApprovalEntity> findTop30ByWorkspaceIdOrderByCreatedAtDesc(UUID workspaceId);
}
