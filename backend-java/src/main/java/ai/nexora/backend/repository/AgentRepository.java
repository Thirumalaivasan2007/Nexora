package ai.nexora.backend.repository;

import ai.nexora.backend.domain.AgentEntity;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface AgentRepository extends JpaRepository<AgentEntity, UUID> {
    List<AgentEntity> findTop50ByWorkspaceIdOrderByCreatedAtDesc(UUID workspaceId);
}
