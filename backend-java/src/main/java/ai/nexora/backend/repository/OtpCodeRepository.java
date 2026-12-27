package ai.nexora.backend.repository;

import ai.nexora.backend.domain.OtpCodeEntity;
import java.time.OffsetDateTime;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.transaction.annotation.Transactional;

public interface OtpCodeRepository extends JpaRepository<OtpCodeEntity, UUID> {
    Optional<OtpCodeEntity> findTopByEmailIgnoreCaseAndPurposeAndConsumedAtIsNullAndExpiresAtAfterOrderByCreatedAtDesc(
            String email, String purpose, OffsetDateTime now);

    boolean existsByEmailIgnoreCaseAndPurposeAndCodeHash(
            String email, String purpose, String codeHash);

    @Modifying
    @Transactional
    @Query("update OtpCodeEntity o set o.consumedAt = :now where lower(o.email) = lower(:email) and o.purpose in :purposes and o.consumedAt is null")
    int consumeAllActiveByEmailAndPurposes(
            @Param("email") String email,
            @Param("purposes") java.util.List<String> purposes,
            @Param("now") OffsetDateTime now);

    @Modifying
    @Transactional
    @Query("delete from OtpCodeEntity o where o.expiresAt < :cutoff")
    int deleteExpiredBefore(@Param("cutoff") OffsetDateTime cutoff);
}
