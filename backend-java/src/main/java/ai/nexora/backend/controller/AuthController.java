package ai.nexora.backend.controller;

import ai.nexora.backend.domain.UserEntity;
import ai.nexora.backend.repository.UserRepository;
import ai.nexora.backend.service.AuthCryptoService;
import ai.nexora.backend.service.AuthSessionService;
import ai.nexora.backend.service.EmailService;
import ai.nexora.backend.service.OtpStoreService;
import ai.nexora.backend.web.GlobalExceptionHandler.ApiException;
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
@RequestMapping("/api/auth")
public class AuthController {
    private final UserRepository userRepo;
    private final AuthCryptoService crypto;
    private final OtpStoreService otpStore;
    private final EmailService emailService;
    private final AuthSessionService sessionService;

    public AuthController(
            UserRepository userRepo,
            AuthCryptoService crypto,
            OtpStoreService otpStore,
            EmailService emailService,
            AuthSessionService sessionService) {
        this.userRepo = userRepo;
        this.crypto = crypto;
        this.otpStore = otpStore;
        this.emailService = emailService;
        this.sessionService = sessionService;
    }

    @PostMapping("/register")
    public Map<String, Object> register(@RequestBody Map<String, Object> body, HttpServletResponse response) {
        String step = str(body.get("step"));
        String name = str(body.get("name"));
        String email = str(body.get("email")).toLowerCase();
        String password = body.get("password") instanceof String s ? s : "";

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
            String code = crypto.generateNumericOtp(6);
            otpStore.createOtp(email, code, "register");
            EmailService.OtpDelivery delivery = emailService.sendOtpEmail(email, code, "account verification");

            sessionService.recordAuthAudit("Auth & Security",
                    "Signup verification OTP issued (" + delivery.deliveredVia() + ")",
                    email, Map.of());

            Map<String, Object> resp = new LinkedHashMap<>();
            resp.put("ok", true);
            resp.put("step", "otp_sent");
            resp.put("email", email);
            resp.put("deliveredVia", delivery.deliveredVia());
            if (delivery.previewCode() != null) resp.put("previewCode", delivery.previewCode());
            resp.put("message", "smtp".equals(delivery.deliveredVia())
                    ? "6-digit verification code sent to your email."
                    : "SMTP not configured — use the local preview code below to finish creating your account.");
            return resp;
        }

        String code = str(body.get("code"));
        if (!code.matches("^\\d{6}$")) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Enter the 6-digit verification code.");
        }

        if (!otpStore.verifyAndConsumeOtp(email, code, "register")) {
            sessionService.recordAuthAudit("Auth & Security",
                    "Invalid or expired signup OTP attempt", email, Map.of());
            throw new ApiException(HttpStatus.UNAUTHORIZED,
                    "Invalid or expired verification code. Request a new code.");
        }

        long existingCount = userRepo.count();
        String assignedRole = existingCount == 0 ? "admin" : "developer";

        UserEntity created = new UserEntity();
        created.setEmail(email);
        created.setName(name);
        created.setPasswordHash(crypto.hashPassword(password));
        created.setRole(assignedRole);
        created.setEmailVerified(true);
        created.setStatus("active");
        created = userRepo.save(created);

        sessionService.recordAuthAudit("Auth & Security",
                "Registered account (" + assignedRole + ") with email OTP verification",
                created.getEmail(), Map.of("role", assignedRole));

        return sessionService.issueFullSession(created, "password", true, response,
                Map.of("firstAdmin", existingCount == 0));
    }

    @PostMapping("/login")
    public Map<String, Object> login(@RequestBody Map<String, Object> body, HttpServletResponse response) {
        String step = str(body.get("step"));
        String email = str(body.get("email")).toLowerCase();
        String password = body.get("password") instanceof String s ? s : "";

        if ((!"send_otp".equals(step) && !"verify_otp".equals(step))
                || !isValidEmail(email) || password.isEmpty()) {
            throw new ApiException(HttpStatus.BAD_REQUEST,
                    "Provide a valid email, password, and verification step.");
        }

        Optional<UserEntity> userOpt = userRepo.findByEmailIgnoreCase(email);
        if (userOpt.isPresent() && "pending".equals(userOpt.get().getStatus())) {
            throw new ApiException(HttpStatus.FORBIDDEN,
                    "Your invitation is pending confirmation. Open your invite link and click OK to activate your account.");
        }

        if (userOpt.isEmpty()
                || userOpt.get().getPasswordHash() == null
                || !crypto.verifyPassword(password, userOpt.get().getPasswordHash())) {
            sessionService.recordAuthAudit("Auth & Security",
                    "Failed password login attempt", email, Map.of());
            throw new ApiException(HttpStatus.UNAUTHORIZED, "Invalid email or password.");
        }

        UserEntity user = userOpt.get();

        if ("send_otp".equals(step)) {
            String code = crypto.generateNumericOtp(6);
            otpStore.createOtp(email, code, "login");
            EmailService.OtpDelivery delivery = emailService.sendOtpEmail(email, code, "login verification");

            sessionService.recordAuthAudit("Auth & Security",
                    "Password verified; login OTP issued (" + delivery.deliveredVia() + ")",
                    user.getEmail(), Map.of());

            Map<String, Object> resp = new LinkedHashMap<>();
            resp.put("ok", true);
            resp.put("step", "otp_sent");
            resp.put("email", email);
            resp.put("deliveredVia", delivery.deliveredVia());
            if (delivery.previewCode() != null) resp.put("previewCode", delivery.previewCode());
            resp.put("message", "smtp".equals(delivery.deliveredVia())
                    ? "6-digit login verification code sent to your inbox."
                    : "SMTP not configured — use the local preview code below to sign in.");
            return resp;
        }

        String code = str(body.get("code"));
        if (!code.matches("^\\d{6}$")) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Enter the 6-digit verification code.");
        }

        if (!otpStore.verifyAndConsumeOtp(email, code, "login")) {
            sessionService.recordAuthAudit("Auth & Security",
                    "Invalid or expired login OTP attempt", user.getEmail(), Map.of());
            throw new ApiException(HttpStatus.UNAUTHORIZED, "Invalid or expired verification code.");
        }

        if (!user.isEmailVerified()) {
            user.setEmailVerified(true);
            userRepo.save(user);
        }

        if (user.isMfaEnabled() && user.getMfaSecret() != null) {
            sessionService.recordAuthAudit("Auth & Security",
                    "Password + login OTP verified; awaiting authenticator 2FA",
                    user.getEmail(), Map.of());
            return sessionService.issueMfaChallenge(user, "password", response);
        }

        sessionService.recordAuthAudit("Auth & Security",
                "Signed in with password + email OTP", user.getEmail(), Map.of());

        return sessionService.issueFullSession(user, "password", true, response, null);
    }

    private static String str(Object o) {
        return o instanceof String s ? s.trim() : "";
    }

    private static boolean isValidEmail(String email) {
        return email.length() <= 180 && email.contains("@") && email.contains(".");
    }
}
