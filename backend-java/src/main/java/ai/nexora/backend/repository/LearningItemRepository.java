package ai.nexora.backend.repository;

import ai.nexora.backend.domain.LearningItemEntity;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface LearningItemRepository extends JpaRepository<LearningItemEntity, UUID> {
    List<LearningItemEntity> findTop50ByWorkspaceIdAndUserIdOrderByCreatedAtDesc(UUID workspaceId, UUID userId);
}
