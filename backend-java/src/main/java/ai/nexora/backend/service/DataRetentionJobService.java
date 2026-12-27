package ai.nexora.backend.service;

import ai.nexora.backend.repository.AuthSessionRepository;
import ai.nexora.backend.repository.OtpCodeRepository;
import java.time.OffsetDateTime;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;

/**
 * Enforces automated data retention cleanup for expired OTP records and stale auth sessions.
 */
@Service
public class DataRetentionJobService {
    private static final Logger log = LoggerFactory.getLogger(DataRetentionJobService.class);
    private final OtpCodeRepository otpRepo;
    private final AuthSessionRepository sessionRepo;

    public DataRetentionJobService(OtpCodeRepository otpRepo, AuthSessionRepository sessionRepo) {
        this.otpRepo = otpRepo;
        this.sessionRepo = sessionRepo;
    }

    @Scheduled(fixedDelay = 3_600_000L, initialDelay = 120_000L)
    public void purgeExpiredAuthArtifacts() {
        try {
            OffsetDateTime now = OffsetDateTime.now();
            int removedOtps = otpRepo.deleteExpiredBefore(now.minusHours(24));
            int removedSessions = sessionRepo.deleteStaleBefore(now.minusDays(30));
            if (removedOtps > 0 || removedSessions > 0) {
                log.info("[RETENTION] Purged expiredOtpCodes={} staleSessions={}", removedOtps, removedSessions);
            }
        } catch (Exception e) {
            log.warn("[RETENTION] Cleanup skipped: {}", e.getMessage());
        }
    }
}
