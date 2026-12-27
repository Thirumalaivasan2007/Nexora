package ai.nexora.backend.controller;

import ai.nexora.backend.config.NexoraProperties;
import ai.nexora.backend.domain.InvitationEntity;
import ai.nexora.backend.domain.UserEntity;
import ai.nexora.backend.repository.InvitationRepository;
import ai.nexora.backend.repository.UserRepository;
import ai.nexora.backend.service.AuthCryptoService;
import ai.nexora.backend.service.AuthSessionService;
import ai.nexora.backend.service.EmailService;
import ai.nexora.backend.service.OtpStoreService;
import ai.nexora.backend.web.GlobalExceptionHandler.ApiException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.time.OffsetDateTime;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/auth/invite")
public class InviteController {
    private final AuthSessionService sessionService;
    private final AuthCryptoService crypto;
    private final OtpStoreService otpStore;
    private final EmailService emailService;
    private final UserRepository userRepo;
    private final InvitationRepository inviteRepo;
    private final NexoraProperties properties;

    public InviteController(
            AuthSessionService sessionService,
            AuthCryptoService crypto,
            OtpStoreService otpStore,
            EmailService emailService,
            UserRepository userRepo,
            InvitationRepository inviteRepo,
            NexoraProperties properties) {
        this.sessionService = sessionService;
        this.crypto = crypto;
        this.otpStore = otpStore;
        this.emailService = emailService;
        this.userRepo = userRepo;
        this.inviteRepo = inviteRepo;
        this.properties = properties;
    }

    @GetMapping
    public Map<String, Object> listInvites(HttpServletRequest request) {
        AuthSessionService.ActiveSession session = sessionService.requireSession(request, "admin");
        String baseUrl = properties.getAppUrl();
        List<Map<String, Object>> invites = inviteRepo.findTop100ByWorkspaceIdOrderByCreatedAtDesc(session.workspaceId())
                .stream().map(i -> {
                    Map<String, Object> m = new LinkedHashMap<>();
                    m.put("id", i.getId().toString());
                    m.put("email", i.getEmail());
                    m.put("name", i.getName());
                    m.put("role", i.getRole());
                    m.put("invitedBy", i.getInvitedBy());
                    m.put("token", i.getToken());
                    m.put("status", i.getStatus());
                    m.put("expiresAt", i.getExpiresAt());
                    m.put("acceptedAt", i.getAcceptedAt());
                    m.put("acceptUrl", baseUrl + "/invite/" + i.getToken());
                    return m;
                }).toList();
        return Map.of("ok", true, "actor", session.email(), "invites", invites);
    }

    @PostMapping
    @Transactional
    public Map<String, Object> sendInvite(@RequestBody Map<String, Object> body, HttpServletRequest request) {
        AuthSessionService.ActiveSession session = sessionService.requireSession(request, "admin");
        String step = str(body.get("step"));
        String name = str(body.get("name"));
        String inviteeEmail = str(body.get("email")).toLowerCase();
        String role = str(body.get("role"));
        if (role.isEmpty()) role = "developer";

        if ((!"send_admin_otp".equals(step) && !"confirm_and_send".equals(step))
                || !inviteeEmail.contains("@")
                || (!"admin".equals(role) && !"developer".equals(role) && !"viewer".equals(role))) {
            throw new ApiException(HttpStatus.BAD_REQUEST,
                    "Provide a valid invitee email, role, and step.");
        }

        if (inviteeEmail.equalsIgnoreCase(session.email())) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "You cannot invite your own active account.");
        }

        Optional<UserEntity> existingOpt = userRepo.findByEmailIgnoreCase(inviteeEmail);
        if (existingOpt.isPresent()) {
            UserEntity existing = existingOpt.get();
            if ("active".equals(existing.getStatus())) {
                throw new ApiException(HttpStatus.CONFLICT,
                        "An active user with this email already exists.");
            }
            if (existing.getWorkspaceId() != null && !existing.getWorkspaceId().equals(session.workspaceId())) {
                throw new ApiException(HttpStatus.CONFLICT,
                        "A pending invitation already exists for this email in another workspace.");
            }
        }

        if ("send_admin_otp".equals(step)) {
            String code = crypto.generateNumericOtp(6);
            otpStore.createOtp(session.email(), code, "invite");
            EmailService.OtpDelivery delivery = emailService.sendOtpEmail(session.email(), code, "invite authorization");

            sessionService.recordAuthAudit(session.workspaceId(), "Auth & Security",
                    "Sent inviter email OTP to " + session.email() + " for inviting " + inviteeEmail,
                    session.email(), Map.of());

            Map<String, Object> resp = new LinkedHashMap<>();
            resp.put("ok", true);
            resp.put("step", "admin_otp_sent");
            resp.put("inviterEmail", session.email());
            resp.put("deliveredVia", delivery.deliveredVia());
            if (delivery.previewCode() != null) resp.put("previewCode", delivery.previewCode());
            resp.put("message", "smtp".equals(delivery.deliveredVia())
                    ? "6-digit confirmation code sent to inviter email (" + session.email() + ")."
                    : "Enter the verification code for " + session.email() + " to confirm sending the invite.");
            return resp;
        }

        String adminOtp = str(body.get("adminOtp"));
        if (!adminOtp.matches("^\\d{6}$")) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Enter the 6-digit verification code.");
        }

        if (!otpStore.verifyAndConsumeOtp(session.email(), adminOtp, "invite")) {
            sessionService.recordAuthAudit(session.workspaceId(), "Auth & Security",
                    "Invalid inviter email OTP during team invite", session.email(), Map.of());
            throw new ApiException(HttpStatus.UNAUTHORIZED,
                    "Invalid or expired verification code for inviter email.");
        }

        String resolvedName = name.length() >= 2
                ? name
                : inviteeEmail.substring(0, inviteeEmail.indexOf('@')).replaceAll("[._-]+", " ");

        if (existingOpt.isPresent()) {
            UserEntity pendingUser = existingOpt.get();
            pendingUser.setWorkspaceId(session.workspaceId());
            pendingUser.setName(resolvedName);
            pendingUser.setRole(role);
            userRepo.save(pendingUser);
        } else {
            UserEntity pendingUser = new UserEntity();
            pendingUser.setWorkspaceId(session.workspaceId());
            pendingUser.setEmail(inviteeEmail);
            pendingUser.setName(resolvedName);
            pendingUser.setPasswordHash(null);
            pendingUser.setRole(role);
            pendingUser.setEmailVerified(false);
            pendingUser.setStatus("pending");
            userRepo.save(pendingUser);
        }

        List<InvitationEntity> oldPending = inviteRepo.findByEmailIgnoreCaseAndStatus(inviteeEmail, "pending");
        for (InvitationEntity prev : oldPending) {
            prev.setStatus("revoked");
            inviteRepo.save(prev);
        }

        InvitationEntity inv = new InvitationEntity();
        inv.setWorkspaceId(session.workspaceId());
        inv.setEmail(inviteeEmail);
        inv.setName(resolvedName);
        inv.setRole(role);
        inv.setInvitedBy(session.email());
        inv.setToken(UUID.randomUUID().toString());
        inv.setStatus("pending");
        inv.setExpiresAt(OffsetDateTime.now().plusDays(7));
        inv = inviteRepo.save(inv);

        String acceptUrl = properties.getAppUrl() + "/invite/" + inv.getToken();
        String deliveredVia = emailService.sendInviteEmail(inviteeEmail, resolvedName, session.email(), role, acceptUrl);

        sessionService.recordAuthAudit(session.workspaceId(), "Auth & Security",
                "Sent invite request to " + inviteeEmail + " (role: " + role + ", status: pending)",
                session.email(), Map.of("inviteId", inv.getId().toString(), "role", role));

        return Map.of(
                "ok", true,
                "step", "invite_sent",
                "inviteId", inv.getId().toString(),
                "email", inviteeEmail,
                "acceptUrl", acceptUrl,
                "deliveredVia", deliveredVia,
                "message", "smtp".equals(deliveredVia)
                        ? "Invite request emailed to " + inviteeEmail + ". Status stays Pending until they confirm OK."
                        : "Invite created for " + inviteeEmail + " (Status: Pending). Share the confirmation link below."
        );
    }

    @DeleteMapping
    @Transactional
    public Map<String, Object> revokeInvite(@RequestParam(required = false) String id, HttpServletRequest request) {
        AuthSessionService.ActiveSession session = sessionService.requireSession(request, "admin");
        if (id == null || id.isBlank()) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Missing invite id.");
        }
        UUID invId;
        try {
            invId = UUID.fromString(id.trim());
        } catch (IllegalArgumentException e) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Invalid invite id.");
        }

        InvitationEntity inv = inviteRepo.findById(invId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Invite not found."));

        if (inv.getWorkspaceId() == null || !inv.getWorkspaceId().equals(session.workspaceId())) {
            throw new ApiException(HttpStatus.FORBIDDEN, "Invite does not belong to this workspace.");
        }

        inv.setStatus("revoked");
        inviteRepo.save(inv);
        userRepo.deleteByEmailIgnoreCaseAndStatus(inv.getEmail(), "pending");

        sessionService.recordAuthAudit(session.workspaceId(), "Auth & Security",
                "Revoked pending invite for " + inv.getEmail(), session.email(), Map.of());
        return Map.of("ok", true);
    }

    @GetMapping("/{token}")
    public Map<String, Object> getInviteByToken(@PathVariable String token) {
        InvitationEntity inv = inviteRepo.findByToken(token)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Invite not found."));

        if ("accepted".equals(inv.getStatus()) || inv.getAcceptedAt() != null) {
            throw new ApiException(HttpStatus.CONFLICT,
                    "This invitation has already been accepted. Please sign in.");
        }
        if ("declined".equals(inv.getStatus())) {
            throw new ApiException(HttpStatus.GONE, "This invitation was declined.");
        }
        if ("revoked".equals(inv.getStatus())) {
            throw new ApiException(HttpStatus.GONE, "This invitation was cancelled by the admin.");
        }
        if (inv.getExpiresAt().isBefore(OffsetDateTime.now())) {
            throw new ApiException(HttpStatus.GONE, "This invitation has expired.");
        }

        return Map.of(
                "ok", true,
                "email", inv.getEmail(),
                "name", inv.getName(),
                "role", inv.getRole(),
                "invitedBy", inv.getInvitedBy(),
                "status", inv.getStatus(),
                "expiresAt", inv.getExpiresAt()
        );
    }

    @PostMapping("/accept")
    @Transactional
    public Map<String, Object> acceptOrDecline(@RequestBody Map<String, Object> body, HttpServletResponse response) {
        String action = body.get("action") instanceof String s ? s.trim() : "accept";
        String token = str(body.get("token"));
        if (token.isEmpty()) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Missing invitation token.");
        }

        InvitationEntity inv = inviteRepo.findByToken(token)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Invite not found or invalid link."));

        if ("accepted".equals(inv.getStatus()) || inv.getAcceptedAt() != null) {
            throw new ApiException(HttpStatus.CONFLICT, "This invite has already been confirmed and accepted.");
        }
        if ("declined".equals(inv.getStatus())) {
            throw new ApiException(HttpStatus.GONE, "This invite request was declined.");
        }
        if ("revoked".equals(inv.getStatus())) {
            throw new ApiException(HttpStatus.GONE, "This invite was cancelled by the workspace admin.");
        }
        if (inv.getExpiresAt().isBefore(OffsetDateTime.now())) {
            throw new ApiException(HttpStatus.GONE, "This invite has expired. Ask your admin to send a new invite.");
        }

        if ("decline".equals(action)) {
            inv.setStatus("declined");
            inviteRepo.save(inv);
            userRepo.deleteByEmailIgnoreCaseAndStatus(inv.getEmail(), "pending");
            sessionService.recordAuthAudit(inv.getWorkspaceId(), "Auth & Security",
                    "Declined workspace invite from " + inv.getInvitedBy(), inv.getEmail(), Map.of());
            return Map.of("ok", true, "declined", true);
        }

        String name = str(body.get("name"));
        String password = body.get("password") instanceof String s ? s : "";
        if (name.length() < 2 || name.length() > 100 || password.length() < 8 || password.length() > 128) {
            throw new ApiException(HttpStatus.BAD_REQUEST,
                    "Provide your name and a password (minimum 8 characters).");
        }

        Optional<UserEntity> existingOpt = userRepo.findByEmailIgnoreCase(inv.getEmail());
        if (existingOpt.isPresent() && "active".equals(existingOpt.get().getStatus())) {
            throw new ApiException(HttpStatus.CONFLICT,
                    "An active account with this email already exists. Please sign in.");
        }

        inv.setStatus("accepted");
        inv.setAcceptedAt(OffsetDateTime.now());
        inviteRepo.save(inv);

        UserEntity activeUser = existingOpt.orElseGet(UserEntity::new);
        activeUser.setWorkspaceId(inv.getWorkspaceId());
        activeUser.setEmail(inv.getEmail());
        activeUser.setName(name);
        activeUser.setPasswordHash(crypto.hashPassword(password));
        activeUser.setRole(sessionService.normalizeRole(inv.getRole()));
        activeUser.setEmailVerified(true);
        activeUser.setStatus("active");
        activeUser = userRepo.save(activeUser);

        sessionService.recordAuthAudit(inv.getWorkspaceId(), "Auth & Security",
                "Confirmed OK & activated account (role: " + activeUser.getRole() + ")",
                activeUser.getEmail(),
                Map.of("invitedBy", inv.getInvitedBy(), "role", activeUser.getRole()));

        return sessionService.issueFullSession(activeUser, "invite", true, response, Map.of("firstLogin", true));
    }

    private static String str(Object o) {
        return o instanceof String s ? s.trim() : "";
    }
}
