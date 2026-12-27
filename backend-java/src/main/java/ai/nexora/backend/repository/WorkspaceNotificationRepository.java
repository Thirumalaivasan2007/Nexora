package ai.nexora.backend.repository;

import ai.nexora.backend.domain.WorkspaceNotificationEntity;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface WorkspaceNotificationRepository extends JpaRepository<WorkspaceNotificationEntity, UUID> {
    List<WorkspaceNotificationEntity> findTop30ByWorkspaceIdOrderByCreatedAtDesc(UUID workspaceId);
    long countByWorkspaceIdAndReadAtIsNull(UUID workspaceId);
}
