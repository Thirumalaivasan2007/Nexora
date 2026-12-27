package ai.nexora.backend.repository;

import ai.nexora.backend.domain.SamlConnectionEntity;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface SamlConnectionRepository extends JpaRepository<SamlConnectionEntity, UUID> {
    List<SamlConnectionEntity> findAllByOrderByCreatedAtDesc();
    List<SamlConnectionEntity> findByWorkspaceIdOrderByCreatedAtDesc(UUID workspaceId);
}
