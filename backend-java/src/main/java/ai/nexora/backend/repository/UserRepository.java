package ai.nexora.backend.repository;

import ai.nexora.backend.domain.UserEntity;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface UserRepository extends JpaRepository<UserEntity, UUID> {
    Optional<UserEntity> findByEmailIgnoreCase(String email);
    List<UserEntity> findTop100ByWorkspaceIdOrderByCreatedAtDesc(UUID workspaceId);
    long countByWorkspaceIdAndRoleAndStatus(UUID workspaceId, String role, String status);
    void deleteByEmailIgnoreCaseAndStatus(String email, String status);
}
