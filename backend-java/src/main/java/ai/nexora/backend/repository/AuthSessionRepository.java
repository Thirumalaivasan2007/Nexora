package ai.nexora.backend.repository;

import ai.nexora.backend.domain.AuthSessionEntity;
import java.time.OffsetDateTime;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.transaction.annotation.Transactional;

public interface AuthSessionRepository extends JpaRepository<AuthSessionEntity, UUID> {
    Optional<AuthSessionEntity> findByTokenId(String tokenId);

    @Modifying
    @Transactional
    @Query("update AuthSessionEntity s set s.revokedAt = :now where s.userId = :userId and s.revokedAt is null")
    int revokeAllActiveByUserId(@Param("userId") UUID userId, @Param("now") OffsetDateTime now);

    @Modifying
    @Transactional
    @Query("update AuthSessionEntity s set s.revokedAt = :now where s.tokenId = :tokenId and s.revokedAt is null")
    int revokeByTokenId(@Param("tokenId") String tokenId, @Param("now") OffsetDateTime now);

    @Modifying
    @Transactional
    @Query("delete from AuthSessionEntity s where s.expiresAt < :cutoff or (s.revokedAt is not null and s.revokedAt < :cutoff)")
    int deleteStaleBefore(@Param("cutoff") OffsetDateTime cutoff);
}
