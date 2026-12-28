package ai.nexora.backend.repository;

import ai.nexora.backend.domain.AuditLogEntity;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

public interface AuditLogRepository extends JpaRepository<AuditLogEntity, Long> {
    List<AuditLogEntity> findByWorkspaceIdOrderByCreatedAtDesc(UUID workspaceId, Pageable pageable);
    Optional<AuditLogEntity> findTopByWorkspaceIdAndDivisionOrderByCreatedAtDesc(UUID workspaceId, String division);
    Optional<AuditLogEntity> findTopByActorIgnoreCaseAndDivisionOrderByCreatedAtDesc(String actor, String division);
}
