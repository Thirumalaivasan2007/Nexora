package ai.nexora.backend.controller;

import ai.nexora.backend.domain.UserEntity;
import ai.nexora.backend.domain.WorkspaceEntity;
import ai.nexora.backend.repository.UserRepository;
import ai.nexora.backend.service.AuthCryptoService;
import ai.nexora.backend.service.AuthRateLimitService;
import ai.nexora.backend.service.AuthSessionService;
import ai.nexora.backend.service.EmailService;
import ai.nexora.backend.service.OtpStoreService;
import ai.nexora.backend.service.WorkspaceService;
import ai.nexora.backend.web.GlobalExceptionHandler.ApiException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Optional;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/auth/otp")
public class OtpController {
    private final UserRepository userRepo;
    private final WorkspaceService workspaceService;
    private final AuthCryptoService crypto;
    private final OtpStoreService otpStore;
    private final EmailService emailService;
    private final AuthSessionService sessionService;
    private final AuthRateLimitService rateLimit;

    public OtpController(
            UserRepository userRepo,
            WorkspaceService workspaceService,
            AuthCryptoService crypto,
            OtpStoreService otpStore,
            EmailService emailService,
            AuthSessionService sessionService,
            AuthRateLimitService rateLimit) {
        this.userRepo = userRepo;
        this.workspaceService = workspaceService;
        this.crypto = crypto;
        this.otpStore = otpStore;
        this.emailService = emailService;
        this.sessionService = sessionService;
        this.rateLimit = rateLimit;
    }

    @PostMapping("/request")
    public Map<String, Object> requestOtp(@RequestBody Map<String, Object> body, HttpServletRequest request) {
        String email = body.get("email") instanceof String s ? s.trim().toLowerCase() : "";
        if (email.length() > 180 || !email.contains("@") || !email.contains(".")) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Provide a valid email address.");
        }

        Optional<UserEntity> existingOpt = userRepo.findByEmailIgnoreCase(email);
        if (existingOpt.isPresent() && "pending".equals(existingOpt.get().getStatus())) {
            throw new ApiException(HttpStatus.FORBIDDEN,
                    "Your invitation is pending confirmation. Open your invite link and confirm OK to activate your account.");
        }

        String code = crypto.generateNumericOtp(6);
        rateLimit.assertOtpSendAllowed(email + ":otp_login", rateLimit.extractClientIp(request));
        otpStore.createOtp(email, code, "login");
        EmailService.OtpDelivery delivery = emailService.sendOtpEmail(email, code, "sign-in");

        if (existingOpt.isPresent()) {
            sessionService.recordAuthAudit(existingOpt.get().getWorkspaceId(), "Auth & Security",
                    "Issued 6-digit email OTP (" + delivery.deliveredVia() + ")",
                    email, Map.of());
        }

        Map<String, Object> resp = new LinkedHashMap<>();
        resp.put("ok", true);
        resp.put("email", email);
        resp.put("deliveredVia", delivery.deliveredVia());
        if (delivery.previewCode() != null) resp.put("previewCode", delivery.previewCode());
        resp.put("message", !"local_preview".equals(delivery.deliveredVia())
                ? "6-digit verification code sent to your inbox."
                : "Enter the 6-digit verification code below to sign in.");
        return resp;
    }

    @PostMapping("/verify")
    public Map<String, Object> verifyOtp(@RequestBody Map<String, Object> body, HttpServletResponse response) {
        String email = body.get("email") instanceof String s ? s.trim().toLowerCase() : "";
        String code = body.get("code") instanceof String s ? s.trim() : "";
        String name = body.get("name") instanceof String s ? s.trim() : "";

        if (!email.contains("@") || !code.matches("^\\d{6}$")) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Enter a valid email and 6-digit code.");
        }

        if (!otpStore.verifyAndConsumeOtp(email, code, "login")) {
            throw new ApiException(HttpStatus.UNAUTHORIZED, "Invalid or expired verification code.");
        }

        Optional<UserEntity> userOpt = userRepo.findByEmailIgnoreCase(email);
        if (userOpt.isPresent() && "pending".equals(userOpt.get().getStatus())) {
            throw new ApiException(HttpStatus.FORBIDDEN,
                    "Your invitation is pending confirmation. Open your invite link and confirm OK first.");
        }

        UserEntity user;
        if (userOpt.isEmpty()) {
            String resolvedName = name.length() >= 2
                    ? name
                    : email.substring(0, email.indexOf('@')).replaceAll("[._-]+", " ");
            WorkspaceEntity ws = workspaceService.createWorkspaceForOwner(resolvedName, email);

            user = new UserEntity();
            user.setWorkspaceId(ws.getId());
            user.setEmail(email);
            user.setName(resolvedName);
            user.setPasswordHash(null);
            user.setRole("admin");
            user.setEmailVerified(true);
            user.setStatus("active");
            user = userRepo.save(user);
            workspaceService.ensureMembership(ws.getId(), user.getId(), "admin", "active");
        } else {
            user = userOpt.get();
            if (!user.isEmailVerified()) {
                user.setEmailVerified(true);
                user = userRepo.save(user);
            }
        }

        if (user.isMfaEnabled() && user.getMfaSecret() != null) {
            sessionService.recordAuthAudit(user.getWorkspaceId(), "Auth & Security",
                    "Email OTP verified; awaiting authenticator 2FA", user.getEmail(), Map.of());
            return sessionService.issueMfaChallenge(user, "otp", response);
        }

        sessionService.recordAuthAudit(user.getWorkspaceId(), "Auth & Security",
                "Signed in via Email OTP", user.getEmail(), Map.of());
        return sessionService.issueFullSession(user, "otp", true, response, null);
    }
}
