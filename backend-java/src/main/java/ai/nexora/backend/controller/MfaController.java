package ai.nexora.backend.controller;

import ai.nexora.backend.domain.UserEntity;
import ai.nexora.backend.repository.UserRepository;
import ai.nexora.backend.service.AuthCryptoService;
import ai.nexora.backend.service.AuthSessionService;
import ai.nexora.backend.service.MfaPolicyService;
import ai.nexora.backend.service.OtpStoreService;
import ai.nexora.backend.web.GlobalExceptionHandler.ApiException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.util.List;
import java.util.Map;
import java.util.OptionalLong;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/auth/mfa")
public class MfaController {
    private final AuthSessionService sessionService;
    private final AuthCryptoService crypto;
    private final OtpStoreService otpStore;
    private final UserRepository userRepo;
    private final MfaPolicyService mfaPolicy;

    public MfaController(
            AuthSessionService sessionService,
            AuthCryptoService crypto,
            OtpStoreService otpStore,
            UserRepository userRepo,
            MfaPolicyService mfaPolicy) {
        this.sessionService = sessionService;
        this.crypto = crypto;
        this.otpStore = otpStore;
        this.userRepo = userRepo;
        this.mfaPolicy = mfaPolicy;
    }

    @GetMapping("/policy")
    public Map<String, Object> getPolicy(HttpServletRequest request) {
        AuthSessionService.ActiveSession session = sessionService.requireSession(request);
        boolean enforced = mfaPolicy.isAdminMfaEnforced(session.workspaceId());
        return Map.of(
                "ok", true,
                "requireAdminMfa", enforced,
                "callerMfaEnabled", session.mfaEnabled()
        );
    }

    @PostMapping("/policy")
    public Map<String, Object> updatePolicy(
            @RequestBody Map<String, Object> body,
            HttpServletRequest request) {
        AuthSessionService.ActiveSession session = sessionService.requireSession(request, "admin");
        boolean requireAdminMfa = body != null && Boolean.TRUE.equals(body.get("requireAdminMfa"));
        boolean saved = mfaPolicy.setAdminMfaEnforced(session, requireAdminMfa);
        return Map.of("ok", true, "requireAdminMfa", saved);
    }

    @GetMapping
    public Map<String, Object> setupMfa(HttpServletRequest request) {
        AuthSessionService.ActiveSession session = sessionService.requireSession(request);
        String secretBase32 = crypto.generateBase32Secret(20);
        String otpauthUri = crypto.buildOtpAuthUri(session.email(), secretBase32);
        String qrDataUrl = crypto.generateQrDataUrl(otpauthUri);

        return Map.of(
                "mfaEnabled", session.mfaEnabled(),
                "secretBase32", secretBase32,
                "otpauthUri", otpauthUri,
                "qrDataUrl", qrDataUrl
        );
    }

    @PostMapping
    public Map<String, Object> handleMfa(
            @RequestBody Map<String, Object> body,
            HttpServletRequest request,
            HttpServletResponse response) {
        String action = body.get("action") instanceof String s ? s : "";
        String code = body.get("code") instanceof String s ? s.trim() : "";

        if ("verify".equals(action)) {
            if (code.length() < 6 || code.length() > 16) {
                throw new ApiException(HttpStatus.BAD_REQUEST, "Invalid MFA payload.");
            }
            AuthCryptoService.MfaPendingPayload pending = sessionService.getPendingMfaSession(request);
            if (pending == null) {
                throw new ApiException(HttpStatus.UNAUTHORIZED, "MFA challenge expired. Please sign in again.");
            }
            UserEntity user = userRepo.findById(UUID.fromString(pending.sub()))
                    .orElseThrow(() -> new ApiException(HttpStatus.BAD_REQUEST, "Account not configured for MFA."));
            if (user.getMfaSecret() == null) {
                throw new ApiException(HttpStatus.BAD_REQUEST, "Account not configured for MFA.");
            }

            OptionalLong matchedBucket = crypto.verifyTotpBucket(user.getMfaSecret(), code);
            boolean totpValid = matchedBucket.isPresent()
                    && otpStore.markTotpBucketUsedIfFresh(user.getId(), matchedBucket.getAsLong());
            boolean recoveryValid = !totpValid && otpStore.consumeRecoveryCode(user.getId(), code);
            if (!totpValid && !recoveryValid) {
                sessionService.recordAuthAudit(user.getWorkspaceId(), "Auth & Security",
                        "Failed or expired 2FA/MFA verification attempt", user.getEmail(), Map.of());
                throw new ApiException(HttpStatus.UNAUTHORIZED,
                        "Invalid, expired, or already-used authenticator code.");
            }

            sessionService.recordAuthAudit(user.getWorkspaceId(), "Auth & Security",
                    recoveryValid ? "Completed MFA using backup recovery code" : "Completed 2FA authenticator verification",
                    user.getEmail(), Map.of());

            return sessionService.issueFullSession(user, pending.provider(), true, response, null);
        }

        AuthSessionService.ActiveSession session = sessionService.requireSession(request);
        UserEntity user = userRepo.findById(session.userId())
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "User not found."));

        if ("enable".equals(action)) {
            String secretBase32 = body.get("secretBase32") instanceof String s ? s.trim() : "";
            if (secretBase32.length() < 16 || code.length() < 6) {
                throw new ApiException(HttpStatus.BAD_REQUEST, "Invalid MFA payload.");
            }
            OptionalLong enableBucket = crypto.verifyTotpBucket(secretBase32, code);
            if (enableBucket.isEmpty()) {
                throw new ApiException(HttpStatus.BAD_REQUEST,
                        "Authenticator code did not match or expired. Retry with a fresh code.");
            }
            otpStore.markTotpBucketUsedIfFresh(user.getId(), enableBucket.getAsLong());

            List<String> recoveryCodes = crypto.generateRecoveryCodes(8);
            user.setMfaEnabled(true);
            user.setMfaSecret(secretBase32);
            userRepo.save(user);
            otpStore.replaceRecoveryCodes(user.getId(), recoveryCodes);

            sessionService.recordAuthAudit(user.getWorkspaceId(), "Auth & Security",
                    "Enabled TOTP 2FA and generated 8 backup recovery codes", user.getEmail(), Map.of());

            return Map.of("ok", true, "mfaEnabled", true, "recoveryCodes", recoveryCodes);
        }

        if ("disable".equals(action)) {
            if (!user.isMfaEnabled() || user.getMfaSecret() == null) {
                return Map.of("ok", true, "mfaEnabled", false);
            }
            OptionalLong disableBucket = crypto.verifyTotpBucket(user.getMfaSecret(), code);
            boolean validTotp = disableBucket.isPresent()
                    && otpStore.markTotpBucketUsedIfFresh(user.getId(), disableBucket.getAsLong());
            boolean validRecovery = !validTotp && otpStore.consumeRecoveryCode(user.getId(), code);
            if (!validTotp && !validRecovery) {
                throw new ApiException(HttpStatus.BAD_REQUEST,
                        "Enter a valid 2FA or recovery code to disable MFA.");
            }
            user.setMfaEnabled(false);
            user.setMfaSecret(null);
            userRepo.save(user);
            otpStore.replaceRecoveryCodes(user.getId(), List.of());

            sessionService.recordAuthAudit(user.getWorkspaceId(), "Auth & Security", "Disabled 2FA/MFA", user.getEmail(), Map.of());
            return Map.of("ok", true, "mfaEnabled", false);
        }

        throw new ApiException(HttpStatus.BAD_REQUEST, "Invalid MFA payload.");
    }
}
