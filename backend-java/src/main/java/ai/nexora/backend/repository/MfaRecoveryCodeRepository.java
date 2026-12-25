package ai.nexora.backend.repository;

import ai.nexora.backend.domain.MfaRecoveryCodeEntity;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface MfaRecoveryCodeRepository extends JpaRepository<MfaRecoveryCodeEntity, UUID> {
    void deleteByUserId(UUID userId);
    Optional<MfaRecoveryCodeEntity> findFirstByUserIdAndCodeHashAndUsedAtIsNull(UUID userId, String codeHash);
}
