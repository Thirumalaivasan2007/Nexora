package ai.nexora.backend.repository;

import ai.nexora.backend.domain.WorkspaceSettingEntity;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface WorkspaceSettingRepository extends JpaRepository<WorkspaceSettingEntity, UUID> {
}
