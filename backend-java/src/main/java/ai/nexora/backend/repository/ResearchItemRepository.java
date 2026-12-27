package ai.nexora.backend.repository;

import ai.nexora.backend.domain.ResearchItemEntity;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ResearchItemRepository extends JpaRepository<ResearchItemEntity, UUID> {
    List<ResearchItemEntity> findTop50ByWorkspaceIdOrderByCreatedAtDesc(UUID workspaceId);
}
