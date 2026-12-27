package ai.nexora.backend.repository;

import ai.nexora.backend.domain.AiUsageLogEntity;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface AiUsageLogRepository extends JpaRepository<AiUsageLogEntity, Long> {
    List<AiUsageLogEntity> findTop50ByWorkspaceIdOrderByCreatedAtDesc(UUID workspaceId);

    @Query("SELECT COALESCE(SUM(u.totalTokens), 0) FROM AiUsageLogEntity u WHERE u.workspaceId = :workspaceId AND u.createdAt >= :since")
    long sumTokensSince(@Param("workspaceId") UUID workspaceId, @Param("since") OffsetDateTime since);

    @Query("SELECT COALESCE(SUM(u.estimatedCostMicroUsd), 0) FROM AiUsageLogEntity u WHERE u.workspaceId = :workspaceId AND u.createdAt >= :since")
    long sumCostMicroUsdSince(@Param("workspaceId") UUID workspaceId, @Param("since") OffsetDateTime since);
}
