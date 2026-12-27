package ai.nexora.backend.repository;

import ai.nexora.backend.domain.InvitationEntity;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface InvitationRepository extends JpaRepository<InvitationEntity, UUID> {
    Optional<InvitationEntity> findByToken(String token);
    List<InvitationEntity> findByEmailIgnoreCaseAndStatus(String email, String status);
    List<InvitationEntity> findTop100ByWorkspaceIdOrderByCreatedAtDesc(UUID workspaceId);
}
