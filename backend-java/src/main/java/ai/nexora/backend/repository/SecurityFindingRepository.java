package ai.nexora.backend.repository;

import ai.nexora.backend.domain.SecurityFindingEntity;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface SecurityFindingRepository extends JpaRepository<SecurityFindingEntity, UUID> {
    List<SecurityFindingEntity> findTop50ByWorkspaceIdOrderByCreatedAtDesc(UUID workspaceId);
}
