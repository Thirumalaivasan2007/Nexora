package ai.nexora.backend.repository;

import ai.nexora.backend.domain.AgentRunEntity;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface AgentRunRepository extends JpaRepository<AgentRunEntity, UUID> {
    List<AgentRunEntity> findTop30ByWorkspaceIdOrderByCreatedAtDesc(UUID workspaceId);
}
