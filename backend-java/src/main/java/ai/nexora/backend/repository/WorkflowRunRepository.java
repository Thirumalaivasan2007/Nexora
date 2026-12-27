package ai.nexora.backend.repository;

import ai.nexora.backend.domain.WorkflowRunEntity;
import java.util.Collection;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface WorkflowRunRepository extends JpaRepository<WorkflowRunEntity, UUID> {
    List<WorkflowRunEntity> findTop20ByWorkflowIdInOrderByExecutedAtDesc(Collection<UUID> workflowIds);
}
