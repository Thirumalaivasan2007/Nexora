package ai.nexora.backend.repository;

import ai.nexora.backend.domain.BusinessItemEntity;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface BusinessItemRepository extends JpaRepository<BusinessItemEntity, UUID> {
    List<BusinessItemEntity> findTop50ByWorkspaceIdOrderByCreatedAtDesc(UUID workspaceId);
}
