package ai.nexora.backend.service;

import ai.nexora.backend.domain.AuditLogEntity;
import ai.nexora.backend.repository.AuditLogRepository;
import ai.nexora.backend.web.GlobalExceptionHandler.ApiException;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;

/**
 * Enforces per-workspace Admin TOTP 2FA requirements stored durably in audit policy logs.
 */
@Service
public class MfaPolicyService {
    public static final String POLICY_DIVISION = "Security Policy";

    private final AuditLogRepository auditRepo;
    private final AuthSessionService sessionService;

    public MfaPolicyService(AuditLogRepository auditRepo, AuthSessionService sessionService) {
        this.auditRepo = auditRepo;
        this.sessionService = sessionService;
    }

    public boolean isAdminMfaEnforced(UUID workspaceId) {
        if (workspaceId == null) return false;
        Optional<AuditLogEntity> latest =
                auditRepo.findTopByWorkspaceIdAndDivisionOrderByCreatedAtDesc(workspaceId, POLICY_DIVISION);
        if (latest.isEmpty() || latest.get().getMetadata() == null) return false;
        return Boolean.TRUE.equals(latest.get().getMetadata().get("requireAdminMfa"));
    }

    public void assertAdminPolicySatisfied(AuthSessionService.ActiveSession session) {
        if (session == null || !"admin".equals(session.role())) return;
        if (isAdminMfaEnforced(session.workspaceId()) && !session.mfaEnabled()) {
            throw new ApiException(
                    HttpStatus.FORBIDDEN,
                    "Workspace policy enforces TOTP 2FA on Admin accounts. Activate Authenticator 2FA under Platform -> Security first."
            );
        }
    }

    public boolean setAdminMfaEnforced(AuthSessionService.ActiveSession session, boolean requireAdminMfa) {
        if (session == null || !"admin".equals(session.role())) {
            throw new ApiException(HttpStatus.FORBIDDEN, "Only a Workspace Admin can change Admin 2FA policy.");
        }
        if (requireAdminMfa && !session.mfaEnabled()) {
            throw new ApiException(
                    HttpStatus.BAD_REQUEST,
                    "Enable Authenticator 2FA on your own Admin account before enforcing 2FA for all Admins."
            );
        }
        sessionService.recordAuthAudit(
                session.workspaceId(),
                POLICY_DIVISION,
                requireAdminMfa ? "Enforced mandatory 2FA for all Workspace Admins" : "Relaxed Admin 2FA enforcement policy",
                session.email(),
                Map.of("requireAdminMfa", requireAdminMfa)
        );
        return requireAdminMfa;
    }
}
