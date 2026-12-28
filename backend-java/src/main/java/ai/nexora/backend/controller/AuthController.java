package ai.nexora.backend.controller;

import ai.nexora.backend.config.NexoraProperties;
import ai.nexora.backend.domain.UserEntity;
import ai.nexora.backend.domain.WorkspaceEntity;
import ai.nexora.backend.domain.WorkspaceMemberEntity;
import ai.nexora.backend.repository.AuditLogRepository;
import ai.nexora.backend.repository.UserRepository;
import ai.nexora.backend.repository.WorkspaceMemberRepository;
import ai.nexora.backend.repository.WorkspaceRepository;
import ai.nexora.backend.service.AuthCryptoService;
import ai.nexora.backend.service.AuthRateLimitService;
import ai.nexora.backend.service.AuthSessionService;
import ai.nexora.backend.service.EmailService;
import ai.nexora.backend.service.InputSanitizer;
import ai.nexora.backend.service.OtpStoreService;
import ai.nexora.backend.service.WorkspaceService;
import ai.nexora.backend.web.GlobalExceptionHandler.ApiException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/auth")
public class AuthController {
    private final UserRepository userRepo;
    private final WorkspaceRepository workspaceRepo;
    private final WorkspaceMemberRepository memberRepo;
    private final AuditLogRepository auditRepo;
    private final WorkspaceService workspaceService;
    private final AuthCryptoService crypto;
    private final OtpStoreService otpStore;
    private final EmailService emailService;
    private final AuthSessionService sessionService;
    private final AuthRateLimitService rateLimit;
    private final NexoraProperties properties;

    public AuthController(
            UserRepository userRepo,
            WorkspaceRepository workspaceRepo,
            WorkspaceMemberRepository memberRepo,
            AuditLogRepository auditRepo,
            WorkspaceService workspaceService,
            AuthCryptoService crypto,
            OtpStoreService otpStore,
            EmailService emailService,
            AuthSessionService sessionService,
            AuthRateLimitService rateLimit,
            NexoraProperties properties) {
        this.userRepo = userRepo;
        this.workspaceRepo = workspaceRepo;
        this.memberRepo = memberRepo;
        this.auditRepo = auditRepo;
        this.workspaceService = workspaceService;
        this.crypto = crypto;
        this.otpStore = otpStore;
        this.emailService = emailService;
        this.sessionService = sessionService;
        this.rateLimit = rateLimit;
        this.properties = properties;
    }

    @PostMapping("/register")
    public Map<String, Object> register(
            @RequestBody Map<String, Object> body,
            HttpServletRequest request,
            HttpServletResponse response) {
        String step = str(body.get("step"));
        String name = InputSanitizer.cleanInline(body.get("name"), 100);
        String email = str(body.get("email")).toLowerCase();
        String password = body.get("password") instanceof String s ? s : "";
        boolean marketingConsent = Boolean.TRUE.equals(body.get("marketingConsent"));
        boolean termsAccepted = !Boolean.FALSE.equals(body.get("termsAccepted"));

        if ((!"send_otp".equals(step) && !"verify_otp".equals(step))
                || name.length() < 2 || name.length() > 100
                || !isValidEmail(email) || password.length() < 8 || password.length() > 128) {
            throw new ApiException(HttpStatus.BAD_REQUEST,
                    "Provide a valid name, email, and password (minimum 8 characters).");
        }

        Optional<UserEntity> existingOpt = userRepo.findByEmailIgnoreCase(email);
        if (existingOpt.isPresent()) {
            UserEntity existing = existingOpt.get();
            if ("pending".equals(existing.getStatus())) {
                throw new ApiException(HttpStatus.FORBIDDEN,
                        "An invitation is already pending for this email. Open the invite link sent to you and confirm OK to activate.");
            }
            throw new ApiException(HttpStatus.CONFLICT,
                    "An account with this email already exists. Sign in instead.");
        }

        if ("send_otp".equals(step)) {
            rateLimit.assertOtpSendAllowed(email + ":register", rateLimit.extractClientIp(request));
            String code = crypto.generateNumericOtp(6);
            otpStore.createOtp(email, code, "register");
            EmailService.OtpDelivery delivery = emailService.sendOtpEmail(email, code, "account verification");

            Map<String, Object> resp = new LinkedHashMap<>();
            resp.put("ok", true);
            resp.put("step", "otp_sent");
            resp.put("email", email);
            resp.put("deliveredVia", delivery.deliveredVia());
            if (delivery.previewCode() != null) resp.put("previewCode", delivery.previewCode());
            resp.put("message", !"local_preview".equals(delivery.deliveredVia())
                    ? "6-digit verification code sent to your email."
                    : "Enter the 6-digit preview verification code below to finish creating your account.");
            return resp;
        }

        String code = str(body.get("code"));
        if (!code.matches("^\\d{6}$")) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Enter the 6-digit verification code.");
        }

        if (!otpStore.verifyAndConsumeOtp(email, code, "register")) {
            throw new ApiException(HttpStatus.UNAUTHORIZED,
                    "Invalid or expired verification code. Request a new code.");
        }

        // SaaS multi-tenant: every new customer gets their own isolated workspace as Admin (Owner)
        WorkspaceEntity ws = workspaceService.createWorkspaceForOwner(name, email);

        UserEntity created = new UserEntity();
        created.setWorkspaceId(ws.getId());
        created.setEmail(email);
        created.setName(name);
        created.setPasswordHash(crypto.hashPassword(password));
        created.setRole("admin");
        created.setEmailVerified(true);
        created.setStatus("active");
        created = userRepo.save(created);
        workspaceService.ensureMembership(ws.getId(), created.getId(), "admin", "active");

        sessionService.recordAuthAudit(ws.getId(), "Auth & Security",
                "Created workspace & verified account via email OTP",
                created.getEmail(), Map.of(
                        "role", "admin",
                        "termsAccepted", termsAccepted,
                        "marketingConsent", marketingConsent,
                        "consentRecordedAt", OffsetDateTime.now().toString()
                ));
        sessionService.recordAuthAudit(ws.getId(), "Privacy Consent",
                marketingConsent ? "Opted in to product & security updates" : "Declined optional marketing updates at signup",
                created.getEmail(), Map.of("marketingConsent", marketingConsent, "updatedAt", OffsetDateTime.now().toString()));

        return sessionService.issueFullSession(created, "password", true, response, null);
    }

    @PostMapping("/login")
    public Map<String, Object> login(
            @RequestBody Map<String, Object> body,
            HttpServletRequest request,
            HttpServletResponse response) {
        String step = str(body.get("step"));
        String email = str(body.get("email")).toLowerCase();
        String password = body.get("password") instanceof String s ? s : "";

        if ((!"send_otp".equals(step) && !"verify_otp".equals(step))
                || !isValidEmail(email) || password.isEmpty()) {
            throw new ApiException(HttpStatus.BAD_REQUEST,
                    "Provide a valid email, password, and verification step.");
        }

        rateLimit.assertLoginAllowed(email);

        Optional<UserEntity> userOpt = userRepo.findByEmailIgnoreCase(email);
        if (userOpt.isPresent() && "pending".equals(userOpt.get().getStatus())) {
            throw new ApiException(HttpStatus.FORBIDDEN,
                    "Your invitation is pending confirmation. Open your invite link and click OK to activate your account.");
        }

        if (userOpt.isEmpty()
                || userOpt.get().getPasswordHash() == null
                || !crypto.verifyPassword(password, userOpt.get().getPasswordHash())) {
            rateLimit.recordFailedPassword(email);
            throw new ApiException(HttpStatus.UNAUTHORIZED, "Invalid email or password.");
        }

        rateLimit.clearFailedPassword(email);
        UserEntity user = userOpt.get();

        if ("send_otp".equals(step)) {
            rateLimit.assertOtpSendAllowed(email + ":login", rateLimit.extractClientIp(request));
            String code = crypto.generateNumericOtp(6);
            otpStore.createOtp(email, code, "login");
            EmailService.OtpDelivery delivery = emailService.sendOtpEmail(email, code, "login verification");

            sessionService.recordAuthAudit(user.getWorkspaceId(), "Auth & Security",
                    "Password verified; login OTP issued (" + delivery.deliveredVia() + ")",
                    user.getEmail(), Map.of());

            Map<String, Object> resp = new LinkedHashMap<>();
            resp.put("ok", true);
            resp.put("step", "otp_sent");
            resp.put("email", email);
            resp.put("deliveredVia", delivery.deliveredVia());
            if (delivery.previewCode() != null) resp.put("previewCode", delivery.previewCode());
            resp.put("message", !"local_preview".equals(delivery.deliveredVia())
                    ? "6-digit login verification code sent to your inbox."
                    : "Enter the 6-digit verification code below to sign in.");
            return resp;
        }

        String code = str(body.get("code"));
        if (!code.matches("^\\d{6}$")) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Enter the 6-digit verification code.");
        }

        if (!otpStore.verifyAndConsumeOtp(email, code, "login")) {
            sessionService.recordAuthAudit(user.getWorkspaceId(), "Auth & Security",
                    "Invalid or expired login OTP attempt", user.getEmail(), Map.of());
            throw new ApiException(HttpStatus.UNAUTHORIZED, "Invalid or expired verification code.");
        }

        if (!user.isEmailVerified()) {
            user.setEmailVerified(true);
            userRepo.save(user);
        }

        if (user.isMfaEnabled() && user.getMfaSecret() != null) {
            sessionService.recordAuthAudit(user.getWorkspaceId(), "Auth & Security",
                    "Password + login OTP verified; awaiting authenticator 2FA",
                    user.getEmail(), Map.of());
            return sessionService.issueMfaChallenge(user, "password", response);
        }

        sessionService.recordAuthAudit(user.getWorkspaceId(), "Auth & Security",
                "Signed in with password + email OTP", user.getEmail(), Map.of());

        return sessionService.issueFullSession(user, "password", true, response, null);
    }

    @PostMapping("/password/forgot")
    public Map<String, Object> forgotPassword(
            @RequestBody Map<String, Object> body,
            HttpServletRequest request) {
        String email = str(body != null ? body.get("email") : null).toLowerCase();
        if (!isValidEmail(email)) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Provide a valid email address.");
        }

        rateLimit.assertOtpSendAllowed(email + ":pw_reset", rateLimit.extractClientIp(request));

        Optional<UserEntity> userOpt = userRepo.findByEmailIgnoreCase(email);
        String previewCode = null;
        String previewResetToken = null;
        if (userOpt.isPresent() && "active".equals(userOpt.get().getStatus())) {
            UserEntity user = userOpt.get();
            String code = crypto.generateNumericOtp(6);
            String resetToken = crypto.randomHex(24);
            otpStore.createOtp(email, code, "pw_reset");
            otpStore.createOtp(email, resetToken, "pw_reset_token");

            String resetUrl = properties.getAppUrl()
                    + "/login?resetToken=" + URLEncoder.encode(resetToken, StandardCharsets.UTF_8)
                    + "&email=" + URLEncoder.encode(email, StandardCharsets.UTF_8);

            EmailService.OtpDelivery delivery = emailService.sendPasswordResetEmail(email, code, resetUrl);
            previewCode = delivery.previewCode();
            if (previewCode != null) {
                previewResetToken = resetToken;
            }
            sessionService.recordAuthAudit(user.getWorkspaceId(), "Auth & Security",
                    "Password reset code & single-use link issued (" + delivery.deliveredVia() + ")",
                    user.getEmail(), Map.of());
        }

        // Uniform response prevents user enumeration on password reset
        Map<String, Object> resp = new LinkedHashMap<>();
        resp.put("ok", true);
        resp.put("step", "reset_otp_sent");
        resp.put("email", email);
        if (previewCode != null) resp.put("previewCode", previewCode);
        if (previewResetToken != null) resp.put("previewResetToken", previewResetToken);
        resp.put("message",
                "If an active account exists for this email, a 6-digit password reset code has been sent.");
        return resp;
    }

    @PostMapping("/password/reset")
    @Transactional
    public Map<String, Object> resetPassword(
            @RequestBody Map<String, Object> body,
            HttpServletResponse response) {
        String email = str(body != null ? body.get("email") : null).toLowerCase();
        String code = str(body != null ? body.get("code") : null);
        String resetToken = str(body != null ? body.get("resetToken") : null);
        String newPassword = body != null && body.get("newPassword") instanceof String s ? s : "";

        boolean hasOtp = code.matches("^\\d{6}$");
        boolean hasToken = resetToken.matches("^[0-9a-fA-F]{48}$");
        if (!isValidEmail(email) || (!hasOtp && !hasToken)
                || newPassword.length() < 8 || newPassword.length() > 128) {
            throw new ApiException(HttpStatus.BAD_REQUEST,
                    "Provide a valid email, 6-digit reset code (or reset link token), and new password (minimum 8 characters).");
        }

        boolean verified = hasToken
                ? otpStore.verifyAndConsumeOtp(email, resetToken, "pw_reset_token")
                : otpStore.verifyAndConsumeOtp(email, code, "pw_reset");
        if (!verified) {
            throw new ApiException(HttpStatus.UNAUTHORIZED, "Invalid, expired, or already-used reset code.");
        }

        UserEntity user = userRepo.findByEmailIgnoreCase(email)
                .filter(u -> "active".equals(u.getStatus()))
                .orElseThrow(() -> new ApiException(HttpStatus.UNAUTHORIZED,
                        "Invalid, expired, or already-used reset code."));

        user.setPasswordHash(crypto.hashPassword(newPassword));
        user.setEmailVerified(true);
        userRepo.save(user);

        // Invalidate any sibling OTP/link from the same reset request & kill all prior sessions
        otpStore.invalidatePurposes(email, List.of("pw_reset", "pw_reset_token"));
        sessionService.revokeAllUserSessions(user.getId());
        rateLimit.clearFailedPassword(email);
        sessionService.deleteCookie(response, AuthCryptoService.SESSION_COOKIE);
        sessionService.deleteCookie(response, AuthCryptoService.MFA_PENDING_COOKIE);

        sessionService.recordAuthAudit(user.getWorkspaceId(), "Auth & Security",
                "Password reset verified via single-use OTP; all prior sessions revoked",
                user.getEmail(), Map.of());

        return Map.of(
                "ok", true,
                "message", "Password updated and all prior sessions signed out. Sign in with your new password."
        );
    }

    @PostMapping("/account/change-email")
    @Transactional
    public Map<String, Object> changeEmail(
            @RequestBody Map<String, Object> body,
            HttpServletRequest request,
            HttpServletResponse response) {
        AuthSessionService.ActiveSession session = sessionService.requireSession(request);
        String step = str(body != null ? body.get("step") : null);
        String newEmail = str(body != null ? body.get("newEmail") : null).toLowerCase();
        String currentPassword = body != null && body.get("currentPassword") instanceof String s ? s : "";

        if ((!"send_otp".equals(step) && !"confirm".equals(step)) || !isValidEmail(newEmail)) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Provide a valid new email address and verification step.");
        }
        if (newEmail.equalsIgnoreCase(session.email())) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "New email matches your current email.");
        }
        if (userRepo.findByEmailIgnoreCase(newEmail).isPresent()) {
            throw new ApiException(HttpStatus.CONFLICT, "That email address is already registered to another account.");
        }

        UserEntity user = userRepo.findById(session.userId())
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "User account not found."));

        // Enforce password re-verification before email changes
        if (user.getPasswordHash() != null) {
            if (currentPassword.isEmpty() || !crypto.verifyPassword(currentPassword, user.getPasswordHash())) {
                throw new ApiException(HttpStatus.UNAUTHORIZED,
                        "Current password is required to change your account email.");
            }
        } else {
            String confirmCurrent = str(body != null ? body.get("confirmCurrentEmail") : null).toLowerCase();
            if (!confirmCurrent.equalsIgnoreCase(session.email())) {
                throw new ApiException(HttpStatus.BAD_REQUEST,
                        "Confirm your current email address to authorize this email change.");
            }
        }

        if ("send_otp".equals(step)) {
            rateLimit.assertOtpSendAllowed(session.email() + ":email_change", rateLimit.extractClientIp(request));
            String code = crypto.generateNumericOtp(6);
            otpStore.createOtp(newEmail, code, "email_change");
            EmailService.OtpDelivery delivery = emailService.sendOtpEmail(newEmail, code, "email change verification");

            Map<String, Object> resp = new LinkedHashMap<>();
            resp.put("ok", true);
            resp.put("step", "otp_sent");
            resp.put("newEmail", newEmail);
            resp.put("deliveredVia", delivery.deliveredVia());
            if (delivery.previewCode() != null) resp.put("previewCode", delivery.previewCode());
            resp.put("message", "Verification code sent to " + newEmail + ".");
            return resp;
        }

        String code = str(body != null ? body.get("code") : null);
        if (!code.matches("^\\d{6}$") || !otpStore.verifyAndConsumeOtp(newEmail, code, "email_change")) {
            throw new ApiException(HttpStatus.UNAUTHORIZED, "Invalid or expired verification code.");
        }

        String oldEmail = user.getEmail();
        user.setEmail(newEmail);
        user.setEmailVerified(true);
        userRepo.save(user);

        sessionService.revokeAllUserSessions(user.getId());
        sessionService.recordAuthAudit(session.workspaceId(), "Auth & Security",
                "Changed account email from " + oldEmail + " to " + newEmail,
                newEmail, Map.of());

        return sessionService.issueFullSessionForWorkspace(
                user, session.workspaceId(), session.provider(), session.mfaVerified(), response,
                Map.of("emailUpdated", true)
        );
    }

    @GetMapping("/account/consent")
    public Map<String, Object> getMarketingConsent(HttpServletRequest request) {
        AuthSessionService.ActiveSession session = sessionService.requireSession(request);
        var latest = auditRepo.findTopByActorIgnoreCaseAndDivisionOrderByCreatedAtDesc(session.email(), "Privacy Consent");
        boolean marketingConsent = latest.isPresent()
                && latest.get().getMetadata() != null
                && Boolean.TRUE.equals(latest.get().getMetadata().get("marketingConsent"));
        return Map.of(
                "ok", true,
                "email", session.email(),
                "marketingConsent", marketingConsent,
                "updatedAt", latest.map(l -> l.getCreatedAt().toString()).orElse("")
        );
    }

    @PostMapping("/account/consent")
    public Map<String, Object> updateMarketingConsent(
            @RequestBody(required = false) Map<String, Object> body,
            HttpServletRequest request) {
        AuthSessionService.ActiveSession session = sessionService.requireSession(request);
        boolean marketingConsent = body != null && Boolean.TRUE.equals(body.get("marketingConsent"));
        sessionService.recordAuthAudit(
                session.workspaceId(),
                "Privacy Consent",
                marketingConsent ? "Opted in to product & security updates" : "Withdrew optional marketing consent",
                session.email(),
                Map.of("marketingConsent", marketingConsent, "updatedAt", OffsetDateTime.now().toString())
        );
        return Map.of("ok", true, "marketingConsent", marketingConsent);
    }

    @GetMapping("/account/export")
    public Map<String, Object> exportMyData(HttpServletRequest request) {
        AuthSessionService.ActiveSession session = sessionService.requireSession(request);
        UserEntity user = userRepo.findById(session.userId())
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "User account not found."));

        Map<String, Object> profile = new LinkedHashMap<>();
        profile.put("id", user.getId().toString());
        profile.put("name", user.getName());
        profile.put("email", user.getEmail());
        profile.put("emailVerified", user.isEmailVerified());
        profile.put("mfaEnabled", user.isMfaEnabled());
        profile.put("status", user.getStatus());
        profile.put("createdAt", user.getCreatedAt());
        profile.put("lastLoginAt", user.getLastLoginAt());

        Map<String, Object> payload = new LinkedHashMap<>();
        payload.put("ok", true);
        payload.put("exportedAt", OffsetDateTime.now().toString());
        payload.put("profile", profile);
        payload.put("workspaces", sessionService.listWorkspacesForUser(user.getId()));
        return payload;
    }

    @DeleteMapping("/account")
    @Transactional
    public Map<String, Object> deleteMyAccount(
            @RequestBody(required = false) Map<String, Object> body,
            HttpServletRequest request,
            HttpServletResponse response) {
        AuthSessionService.ActiveSession session = sessionService.requireSession(request);
        UserEntity user = userRepo.findById(session.userId())
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "User account not found."));

        if (user.getPasswordHash() != null) {
            String password = body != null && body.get("password") instanceof String s ? s : "";
            if (password.isEmpty() || !crypto.verifyPassword(password, user.getPasswordHash())) {
                throw new ApiException(HttpStatus.UNAUTHORIZED,
                        "Enter your current password to permanently delete your account.");
            }
        } else {
            String confirmText = str(body != null ? body.get("confirmText") : null);
            if (!"DELETE".equals(confirmText)) {
                throw new ApiException(HttpStatus.BAD_REQUEST,
                        "Type DELETE to confirm permanent account deletion.");
            }
        }

        List<WorkspaceMemberEntity> memberships = memberRepo.findByUserIdOrderByCreatedAtAsc(user.getId());
        List<UUID> soloWorkspaceIds = new ArrayList<>();

        for (WorkspaceMemberEntity m : memberships) {
            if (!"active".equals(m.getStatus())) continue;
            long activeCount = memberRepo.countByWorkspaceIdAndStatus(m.getWorkspaceId(), "active");
            if (activeCount <= 1) {
                soloWorkspaceIds.add(m.getWorkspaceId());
            } else if ("admin".equals(sessionService.normalizeRole(m.getRole()))) {
                long adminCount = memberRepo.countByWorkspaceIdAndRoleAndStatus(m.getWorkspaceId(), "admin", "active");
                if (adminCount <= 1) {
                    String wsName = workspaceRepo.findById(m.getWorkspaceId())
                            .map(WorkspaceEntity::getName)
                            .orElse("shared workspace");
                    throw new ApiException(HttpStatus.CONFLICT,
                            "You are the sole Admin of '" + wsName + "'. Promote another member to Admin before deleting your account.");
                }
            }
        }

        String deletedEmail = user.getEmail();
        sessionService.revokeAllUserSessions(user.getId());
        userRepo.delete(user);
        userRepo.flush();

        for (UUID soloWsId : soloWorkspaceIds) {
            if (memberRepo.countByWorkspaceIdAndStatus(soloWsId, "active") == 0) {
                workspaceRepo.deleteById(soloWsId);
            }
        }

        sessionService.deleteCookie(response, AuthCryptoService.SESSION_COOKIE);
        sessionService.deleteCookie(response, AuthCryptoService.MFA_PENDING_COOKIE);
        sessionService.deleteCookie(response, AuthCryptoService.OAUTH_STATE_COOKIE);

        return Map.of(
                "ok", true,
                "deletedEmail", deletedEmail,
                "message", "Your account and personal session records have been permanently deleted."
        );
    }

    private static String str(Object o) {
        return o instanceof String s ? s.trim() : "";
    }

    private static boolean isValidEmail(String email) {
        return email.length() <= 180 && email.contains("@") && email.contains(".");
    }
}
