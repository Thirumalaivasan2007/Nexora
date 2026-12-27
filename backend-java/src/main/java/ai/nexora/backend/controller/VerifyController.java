package ai.nexora.backend.controller;

import ai.nexora.backend.domain.VerificationClaimEntity;
import ai.nexora.backend.domain.WorkspaceEntity;
import ai.nexora.backend.repository.ContextDocumentRepository;
import ai.nexora.backend.repository.VerificationClaimRepository;
import ai.nexora.backend.service.AnalyzersService;
import ai.nexora.backend.service.AuthSessionService;
import ai.nexora.backend.service.DatabaseHealthService;
import ai.nexora.backend.service.GeminiService;
import ai.nexora.backend.service.WorkspaceService;
import ai.nexora.backend.web.GlobalExceptionHandler.ApiException;
import jakarta.servlet.http.HttpServletRequest;
import java.util.List;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/verify")
public class VerifyController {
    private final AuthSessionService sessionService;
    private final DatabaseHealthService healthService;
    private final WorkspaceService workspaceService;
    private final ContextDocumentRepository docRepo;
    private final VerificationClaimRepository claimRepo;
    private final AnalyzersService analyzers;
    private final GeminiService geminiService;

    public VerifyController(
            AuthSessionService sessionService,
            DatabaseHealthService healthService,
            WorkspaceService workspaceService,
            ContextDocumentRepository docRepo,
            VerificationClaimRepository claimRepo,
            AnalyzersService analyzers,
            GeminiService geminiService) {
        this.sessionService = sessionService;
        this.healthService = healthService;
        this.workspaceService = workspaceService;
        this.docRepo = docRepo;
        this.claimRepo = claimRepo;
        this.analyzers = analyzers;
        this.geminiService = geminiService;
    }

    @GetMapping
    public Map<String, Object> listClaims(HttpServletRequest request) {
        AuthSessionService.ActiveSession session = sessionService.requireSession(request);
        DatabaseHealthService.HealthStatus health = healthService.check();
        if (!health.connected()) {
            return Map.of("persisted", false, "health", health.toMap(), "claims", List.of());
        }
        WorkspaceEntity ws = workspaceService.getWorkspaceForSession(session, null);
        List<VerificationClaimEntity> claims = claimRepo.findTop50ByWorkspaceIdOrderByCreatedAtDesc(ws.getId());
        return Map.of("persisted", true, "health", health.toMap(), "claims", claims);
    }

    @PostMapping
    public Map<String, Object> verifyClaim(@RequestBody Map<String, Object> body, HttpServletRequest request) {
        AuthSessionService.ActiveSession session = sessionService.requireSession(request, "admin", "developer");
        String claim = body.get("claim") instanceof String s ? s.trim() : "";
        String sourceDoc = body.get("sourceDoc") instanceof String s && !s.isBlank()
                ? s.trim() : "Custom Verification Input";

        if (claim.length() < 3 || claim.length() > 4000 || sourceDoc.length() > 200) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Validation failed");
        }

        DatabaseHealthService.HealthStatus health = healthService.check();
        List<AnalyzersService.ClaimDoc> docsForCheck = List.of();
        WorkspaceEntity ws = null;

        if (health.connected()) {
            try {
                ws = workspaceService.getWorkspaceForSession(session, null);
                docsForCheck = docRepo.findTop30ByWorkspaceIdOrderByCreatedAtDesc(ws.getId()).stream()
                        .map(d -> new AnalyzersService.ClaimDoc(d.getTitle(), d.getContent()))
                        .toList();
            } catch (Exception ignored) {}
        }

        final List<AnalyzersService.ClaimDoc> finalDocsForCheck = docsForCheck;
        java.util.Optional<AnalyzersService.ClaimVerificationResult> aiVerified = geminiService.verifyClaimTracked(
                ws != null ? ws.getId() : session.workspaceId(), session.email(), claim, finalDocsForCheck);
        boolean aiPowered = aiVerified.isPresent();
        AnalyzersService.ClaimVerificationResult verified = aiVerified
                .orElseGet(() -> analyzers.verifyClaimDeterministically(claim, finalDocsForCheck));

        if (health.connected() && ws != null) {
            try {
                VerificationClaimEntity entity = new VerificationClaimEntity();
                entity.setWorkspaceId(ws.getId());
                entity.setClaim(verified.claim());
                entity.setSourceDoc(sourceDoc);
                entity.setStatus(verified.status());
                entity.setConfidence(verified.confidence());
                entity.setCitation(verified.citation());
                entity.setRationale(verified.rationale());
                entity = claimRepo.save(entity);

                workspaceService.recordAudit(ws.getId(), "VeriFlow",
                        "Verified claim (" + verified.status() + ", " + verified.confidence() + "%"
                                + (aiPowered ? ", Gemini AI" : "") + ")",
                        session.name(),
                        Map.of("citation", verified.citation(), "aiPowered", aiPowered));

                return Map.of("persisted", true, "aiPowered", aiPowered, "result", entity, "health", health.toMap());
            } catch (Exception ignored) {}
        }

        return Map.of(
                "persisted", false,
                "aiPowered", aiPowered,
                "result", Map.of(
                        "id", "cl-live-" + System.currentTimeMillis(),
                        "claim", verified.claim(),
                        "status", verified.status(),
                        "confidence", verified.confidence(),
                        "citation", verified.citation(),
                        "rationale", verified.rationale(),
                        "sourceDoc", sourceDoc
                ),
                "health", health.toMap()
        );
    }
}
