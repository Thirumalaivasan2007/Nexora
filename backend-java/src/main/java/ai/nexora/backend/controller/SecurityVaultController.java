package ai.nexora.backend.controller;

import ai.nexora.backend.domain.ContextDocumentEntity;
import ai.nexora.backend.domain.SamlConnectionEntity;
import ai.nexora.backend.domain.SecurityFindingEntity;
import ai.nexora.backend.domain.UserEntity;
import ai.nexora.backend.domain.WorkspaceApiKeyEntity;
import ai.nexora.backend.domain.WorkspaceMemberEntity;
import ai.nexora.backend.domain.WorkspaceSecretEntity;
import ai.nexora.backend.repository.ContextDocumentRepository;
import ai.nexora.backend.repository.SamlConnectionRepository;
import ai.nexora.backend.repository.SecurityFindingRepository;
import ai.nexora.backend.repository.UserRepository;
import ai.nexora.backend.repository.WorkspaceApiKeyRepository;
import ai.nexora.backend.repository.WorkspaceMemberRepository;
import ai.nexora.backend.repository.WorkspaceSecretRepository;
import ai.nexora.backend.service.AuthCryptoService;
import ai.nexora.backend.service.AuthSessionService;
import ai.nexora.backend.service.EncryptionService;
import ai.nexora.backend.service.WorkspaceService;
import ai.nexora.backend.web.GlobalExceptionHandler.ApiException;
import jakarta.servlet.http.HttpServletRequest;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/security")
public class SecurityVaultController {
    private static final Pattern EMAIL_PII = Pattern.compile("[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\\.[a-zA-Z]{2,}");
    private static final Pattern PHONE_PII = Pattern.compile("\\b(?:\\+?\\d{1,3}[-.\\s]?)?\\(?\\d{3}\\)?[-.\\s]?\\d{3}[-.\\s]?\\d{4}\\b");
    private static final Pattern SSN_CARD_PII = Pattern.compile("\\b(?:\\d{3}-\\d{2}-\\d{4}|(?:\\d{4}[- ]?){3}\\d{4})\\b");

    private final AuthSessionService sessionService;
    private final EncryptionService encryption;
    private final AuthCryptoService crypto;
    private final WorkspaceSecretRepository secretRepo;
    private final WorkspaceApiKeyRepository apiKeyRepo;
    private final SecurityFindingRepository findingRepo;
    private final ContextDocumentRepository docRepo;
    private final WorkspaceMemberRepository memberRepo;
    private final UserRepository userRepo;
    private final SamlConnectionRepository samlRepo;
    private final WorkspaceService workspaceService;

    public SecurityVaultController(
            AuthSessionService sessionService,
            EncryptionService encryption,
            AuthCryptoService crypto,
            WorkspaceSecretRepository secretRepo,
            WorkspaceApiKeyRepository apiKeyRepo,
            SecurityFindingRepository findingRepo,
            ContextDocumentRepository docRepo,
            WorkspaceMemberRepository memberRepo,
            UserRepository userRepo,
            SamlConnectionRepository samlRepo,
            WorkspaceService workspaceService) {
        this.sessionService = sessionService;
        this.encryption = encryption;
        this.crypto = crypto;
        this.secretRepo = secretRepo;
        this.apiKeyRepo = apiKeyRepo;
        this.findingRepo = findingRepo;
        this.docRepo = docRepo;
        this.memberRepo = memberRepo;
        this.userRepo = userRepo;
        this.samlRepo = samlRepo;
        this.workspaceService = workspaceService;
    }

    @GetMapping("/secrets")
    public Map<String, Object> listSecrets(HttpServletRequest request) {
        AuthSessionService.ActiveSession session = sessionService.requireSession(request, "admin", "developer");
        List<Map<String, Object>> items = secretRepo.findByWorkspaceIdOrderByCreatedAtDesc(session.workspaceId())
                .stream().map(s -> {
                    Map<String, Object> m = new LinkedHashMap<>();
                    m.put("id", s.getId().toString());
                    m.put("name", s.getName());
                    m.put("hint", s.getHint());
                    m.put("createdBy", s.getCreatedBy());
                    m.put("createdAt", s.getCreatedAt());
                    return m;
                }).toList();
        return Map.of("secrets", items);
    }

    @PostMapping("/secrets")
    public Map<String, Object> saveSecret(@RequestBody Map<String, Object> body, HttpServletRequest request) {
        AuthSessionService.ActiveSession session = sessionService.requireSession(request, "admin");
        String name = str(body.get("name")).toUpperCase().replaceAll("[^A-Z0-9_]", "_");
        String value = body.get("value") instanceof String s ? s.trim() : "";
        if (name.length() < 2 || name.length() > 80 || value.isEmpty() || value.length() > 4000) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Provide a valid secret key name and value.");
        }

        EncryptionService.EncryptedPayload enc = encryption.encrypt(value);
        WorkspaceSecretEntity entity = secretRepo.findByWorkspaceIdAndName(session.workspaceId(), name)
                .orElseGet(WorkspaceSecretEntity::new);
        entity.setWorkspaceId(session.workspaceId());
        entity.setName(name);
        entity.setEncryptedValue(enc.ciphertextBase64());
        entity.setIv(enc.ivBase64());
        entity.setHint(enc.hint());
        entity.setCreatedBy(session.email());
        entity = secretRepo.save(entity);

        workspaceService.recordAudit(session.workspaceId(), "Security Vault",
                "Stored encrypted AES-256-GCM secret \"" + name + "\"", session.email(), Map.of());

        return Map.of("ok", true, "secret", Map.of(
                "id", entity.getId().toString(),
                "name", entity.getName(),
                "hint", entity.getHint(),
                "createdBy", entity.getCreatedBy()
        ));
    }

    @DeleteMapping("/secrets")
    public Map<String, Object> deleteSecret(@RequestParam String id, HttpServletRequest request) {
        AuthSessionService.ActiveSession session = sessionService.requireSession(request, "admin");
        UUID sid = UUID.fromString(id.trim());
        WorkspaceSecretEntity s = secretRepo.findById(sid)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Secret not found."));
        if (!s.getWorkspaceId().equals(session.workspaceId())) {
            throw new ApiException(HttpStatus.FORBIDDEN, "Access denied.");
        }
        secretRepo.deleteById(sid);
        workspaceService.recordAudit(session.workspaceId(), "Security Vault",
                "Deleted vault secret \"" + s.getName() + "\"", session.email(), Map.of());
        return Map.of("ok", true);
    }

    @GetMapping("/api-keys")
    public Map<String, Object> listApiKeys(HttpServletRequest request) {
        AuthSessionService.ActiveSession session = sessionService.requireSession(request, "admin");
        List<Map<String, Object>> keys = apiKeyRepo.findByWorkspaceIdOrderByCreatedAtDesc(session.workspaceId())
                .stream().map(k -> {
                    Map<String, Object> m = new LinkedHashMap<>();
                    m.put("id", k.getId().toString());
                    m.put("name", k.getName());
                    m.put("keyPrefix", k.getKeyPrefix());
                    m.put("role", k.getRole());
                    m.put("createdBy", k.getCreatedBy());
                    m.put("lastUsedAt", k.getLastUsedAt());
                    m.put("createdAt", k.getCreatedAt());
                    return m;
                }).toList();
        return Map.of("apiKeys", keys);
    }

    @PostMapping("/api-keys")
    public Map<String, Object> createApiKey(@RequestBody Map<String, Object> body, HttpServletRequest request) {
        AuthSessionService.ActiveSession session = sessionService.requireSession(request, "admin");
        String name = str(body.get("name"));
        String role = str(body.get("role"));
        if (role.isEmpty()) role = "developer";
        if (name.length() < 2 || (!"developer".equals(role) && !"viewer".equals(role) && !"admin".equals(role))) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Provide a valid API key name and role.");
        }

        String rawKey = "nxr_live_" + crypto.randomHex(20);
        String prefix = rawKey.substring(0, 15) + "...";

        WorkspaceApiKeyEntity entity = new WorkspaceApiKeyEntity();
        entity.setWorkspaceId(session.workspaceId());
        entity.setName(name);
        entity.setKeyPrefix(prefix);
        entity.setKeyHash(crypto.sha256(rawKey));
        entity.setRole(role);
        entity.setCreatedBy(session.email());
        entity = apiKeyRepo.save(entity);

        workspaceService.recordAudit(session.workspaceId(), "Developer API",
                "Created workspace API key \"" + name + "\" (" + prefix + ")", session.email(), Map.of("role", role));

        return Map.of(
                "ok", true,
                "plainTextKey", rawKey,
                "apiKey", Map.of(
                        "id", entity.getId().toString(),
                        "name", entity.getName(),
                        "keyPrefix", entity.getKeyPrefix(),
                        "role", entity.getRole()
                )
        );
    }

    @DeleteMapping("/api-keys")
    public Map<String, Object> revokeApiKey(@RequestParam String id, HttpServletRequest request) {
        AuthSessionService.ActiveSession session = sessionService.requireSession(request, "admin");
        UUID kid = UUID.fromString(id.trim());
        WorkspaceApiKeyEntity key = apiKeyRepo.findById(kid)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "API key not found."));
        if (!key.getWorkspaceId().equals(session.workspaceId())) {
            throw new ApiException(HttpStatus.FORBIDDEN, "Access denied.");
        }
        apiKeyRepo.deleteById(kid);
        return Map.of("ok", true);
    }

    @GetMapping("/compliance")
    public Map<String, Object> getCompliancePosture(HttpServletRequest request) {
        AuthSessionService.ActiveSession session = sessionService.requireSession(request);
        UUID wsId = session.workspaceId();

        List<WorkspaceMemberEntity> members = memberRepo.findByWorkspaceIdOrderByCreatedAtAsc(wsId);
        List<UUID> uids = members.stream().filter(m -> "active".equals(m.getStatus())).map(WorkspaceMemberEntity::getUserId).toList();
        List<UserEntity> users = uids.isEmpty() ? List.of() : userRepo.findAllById(uids);
        long mfaCount = users.stream().filter(UserEntity::isMfaEnabled).count();
        int mfaPercent = users.isEmpty() ? 0 : (int) Math.round((mfaCount * 100.0) / users.size());

        List<SecurityFindingEntity> findings = findingRepo.findTop50ByWorkspaceIdOrderByCreatedAtDesc(wsId);
        long openHigh = findings.stream().filter(f -> !f.isMitigated() && "High".equalsIgnoreCase(f.getSeverity())).count();
        List<SamlConnectionEntity> samls = samlRepo.findByWorkspaceIdOrderByCreatedAtDesc(wsId);

        // Scan ContextOS docs for PII exposures
        List<ContextDocumentEntity> docs = docRepo.findTop50ByWorkspaceIdOrderByCreatedAtDesc(wsId);
        List<Map<String, Object>> piiAlerts = new ArrayList<>();
        for (ContextDocumentEntity doc : docs) {
            String c = doc.getContent() != null ? doc.getContent() : "";
            int emails = countMatches(EMAIL_PII, c);
            int phones = countMatches(PHONE_PII, c);
            int cards = countMatches(SSN_CARD_PII, c);
            if (emails > 0 || phones > 0 || cards > 0) {
                piiAlerts.add(Map.of(
                        "document", doc.getTitle(),
                        "emails", emails,
                        "phones", phones,
                        "cardsOrSsn", cards
                ));
            }
        }

        int score = 70;
        if (mfaPercent >= 50) score += 15;
        if (openHigh == 0) score += 10;
        if (!samls.isEmpty()) score += 5;
        if (!piiAlerts.isEmpty()) score = Math.max(40, score - 10);

        return Map.of(
                "score", Math.min(100, score),
                "activeMembers", users.size(),
                "mfaEnabledCount", mfaCount,
                "mfaPercent", mfaPercent,
                "openHighFindings", openHigh,
                "totalFindings", findings.size(),
                "samlConfigured", !samls.isEmpty(),
                "piiAlerts", piiAlerts
        );
    }

    private static int countMatches(Pattern p, String text) {
        Matcher m = p.matcher(text);
        int count = 0;
        while (m.find() && count < 50) count++;
        return count;
    }

    private static String str(Object o) {
        return o instanceof String s ? s.trim() : "";
    }
}
