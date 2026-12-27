package ai.nexora.backend.repository;

import ai.nexora.backend.domain.WorkspaceMemberEntity;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface WorkspaceMemberRepository extends JpaRepository<WorkspaceMemberEntity, UUID> {
    Optional<WorkspaceMemberEntity> findByWorkspaceIdAndUserId(UUID workspaceId, UUID userId);
    List<WorkspaceMemberEntity> findByWorkspaceIdOrderByCreatedAtAsc(UUID workspaceId);
    List<WorkspaceMemberEntity> findByUserIdOrderByCreatedAtAsc(UUID userId);
    List<WorkspaceMemberEntity> findByUserIdAndStatusOrderByCreatedAtAsc(UUID userId, String status);
    long countByWorkspaceIdAndRoleAndStatus(UUID workspaceId, String role, String status);
    long countByWorkspaceIdAndStatus(UUID workspaceId, String status);
    void deleteByWorkspaceIdAndUserIdAndStatus(UUID workspaceId, UUID userId, String status);
}
