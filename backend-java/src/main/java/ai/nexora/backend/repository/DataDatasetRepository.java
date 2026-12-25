package ai.nexora.backend.repository;

import ai.nexora.backend.domain.DataDatasetEntity;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface DataDatasetRepository extends JpaRepository<DataDatasetEntity, UUID> {
    List<DataDatasetEntity> findTop20ByWorkspaceIdOrderByCreatedAtDesc(UUID workspaceId);
}
