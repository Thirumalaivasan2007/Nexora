package ai.nexora.backend.repository;

import ai.nexora.backend.domain.VerificationClaimEntity;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface VerificationClaimRepository extends JpaRepository<VerificationClaimEntity, UUID> {
    List<VerificationClaimEntity> findTop50ByWorkspaceIdOrderByCreatedAtDesc(UUID workspaceId);
}
