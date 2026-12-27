package ai.nexora.backend.repository;

import ai.nexora.backend.domain.OtpCodeEntity;
import java.time.OffsetDateTime;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface OtpCodeRepository extends JpaRepository<OtpCodeEntity, UUID> {
    Optional<OtpCodeEntity> findTopByEmailIgnoreCaseAndPurposeAndConsumedAtIsNullAndExpiresAtAfterOrderByCreatedAtDesc(
            String email, String purpose, OffsetDateTime now);

    boolean existsByEmailIgnoreCaseAndPurposeAndCodeHash(
            String email, String purpose, String codeHash);
}
