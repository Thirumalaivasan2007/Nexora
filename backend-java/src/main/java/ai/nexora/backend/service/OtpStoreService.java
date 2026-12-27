package ai.nexora.backend.service;

import ai.nexora.backend.domain.MfaRecoveryCodeEntity;
import ai.nexora.backend.domain.OtpCodeEntity;
import ai.nexora.backend.repository.MfaRecoveryCodeRepository;
import ai.nexora.backend.repository.OtpCodeRepository;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class OtpStoreService {
    private final OtpCodeRepository otpRepo;
    private final MfaRecoveryCodeRepository recoveryRepo;
    private final AuthCryptoService crypto;

    public OtpStoreService(
            OtpCodeRepository otpRepo,
            MfaRecoveryCodeRepository recoveryRepo,
            AuthCryptoService crypto) {
        this.otpRepo = otpRepo;
        this.recoveryRepo = recoveryRepo;
        this.crypto = crypto;
    }

    public void createOtp(String email, String code, String purpose) {
        OtpCodeEntity entity = new OtpCodeEntity();
        entity.setEmail(email.trim().toLowerCase());
        entity.setCodeHash(crypto.sha256(code));
        entity.setPurpose(purpose);
        entity.setAttempts(0);
        entity.setExpiresAt(OffsetDateTime.now().plusMinutes(10));
        otpRepo.save(entity);
    }

    public boolean verifyAndConsumeOtp(String email, String code, String purpose) {
        String cleanEmail = email.trim().toLowerCase();
        String candidateHash = crypto.sha256(code.trim());
        OffsetDateTime now = OffsetDateTime.now();

        Optional<OtpCodeEntity> opt = otpRepo
                .findTopByEmailIgnoreCaseAndPurposeAndConsumedAtIsNullAndExpiresAtAfterOrderByCreatedAtDesc(
                        cleanEmail, purpose, now);

        if (opt.isEmpty()) return false;
        OtpCodeEntity latest = opt.get();
        if (latest.getAttempts() >= 5) return false;

        if (!latest.getCodeHash().equals(candidateHash)) {
            latest.setAttempts(latest.getAttempts() + 1);
            otpRepo.save(latest);
            return false;
        }

        latest.setConsumedAt(now);
        otpRepo.save(latest);
        return true;
    }

    public void invalidatePurposes(String email, List<String> purposes) {
        if (email == null || email.isBlank() || purposes == null || purposes.isEmpty()) return;
        otpRepo.consumeAllActiveByEmailAndPurposes(email.trim().toLowerCase(), purposes, OffsetDateTime.now());
    }

    public boolean markTotpBucketUsedIfFresh(UUID userId, long bucket) {
        String key = "totp:" + userId;
        String hash = crypto.sha256(String.valueOf(bucket));
        if (otpRepo.existsByEmailIgnoreCaseAndPurposeAndCodeHash(key, "totp_replay", hash)) {
            return false;
        }
        OffsetDateTime now = OffsetDateTime.now();
        OtpCodeEntity entity = new OtpCodeEntity();
        entity.setEmail(key);
        entity.setPurpose("totp_replay");
        entity.setCodeHash(hash);
        entity.setAttempts(0);
        entity.setConsumedAt(now);
        entity.setExpiresAt(now.plusMinutes(5));
        otpRepo.save(entity);
        return true;
    }

    @Transactional
    public void replaceRecoveryCodes(UUID userId, List<String> plainCodes) {
        recoveryRepo.deleteByUserId(userId);
        if (plainCodes == null || plainCodes.isEmpty()) return;
        for (String code : plainCodes) {
            MfaRecoveryCodeEntity entity = new MfaRecoveryCodeEntity();
            entity.setUserId(userId);
            entity.setCodeHash(crypto.sha256(code.toUpperCase()));
            recoveryRepo.save(entity);
        }
    }

    public boolean consumeRecoveryCode(UUID userId, String plainCode) {
        String hash = crypto.sha256(plainCode.trim().toUpperCase());
        Optional<MfaRecoveryCodeEntity> opt =
                recoveryRepo.findFirstByUserIdAndCodeHashAndUsedAtIsNull(userId, hash);
        if (opt.isEmpty()) return false;
        MfaRecoveryCodeEntity rec = opt.get();
        rec.setUsedAt(OffsetDateTime.now());
        recoveryRepo.save(rec);
        return true;
    }
}
