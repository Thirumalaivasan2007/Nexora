package ai.nexora.backend.controller;

import ai.nexora.backend.domain.ContextDocumentEntity;
import ai.nexora.backend.domain.WorkspaceApiKeyEntity;
import ai.nexora.backend.domain.WorkspaceEntity;
import ai.nexora.backend.repository.ContextDocumentRepository;
import ai.nexora.backend.repository.WorkspaceApiKeyRepository;
import ai.nexora.backend.repository.WorkspaceRepository;
import ai.nexora.backend.service.AnalyzersService;
import ai.nexora.backend.service.AuthCryptoService;
import ai.nexora.backend.service.GeminiService;
import ai.nexora.backend.web.GlobalExceptionHandler.ApiException;
import jakarta.servlet.http.HttpServletRequest;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Public Developer API Gateway (/api/v1/**) authenticated via workspace API keys (Authorization: Bearer nxr_live_...).
 */
@RestController
@RequestMapping("/api/v1")
public class PublicApiV1Controller {
    private final WorkspaceApiKeyRepository apiKeyRepo;
    private final WorkspaceRepository workspaceRepo;
    private final ContextDocumentRepository docRepo;
    private final AuthCryptoService crypto;
    private final GeminiService geminiService;
    private final AnalyzersService analyzers;

    public PublicApiV1Controller(
            WorkspaceApiKeyRepository apiKeyRepo,
            WorkspaceRepository workspaceRepo,
            ContextDocumentRepository docRepo,
            AuthCryptoService crypto,
            GeminiService geminiService,
            AnalyzersService analyzers) {
        this.apiKeyRepo = apiKeyRepo;
        this.workspaceRepo = workspaceRepo;
        this.docRepo = docRepo;
        this.crypto = crypto;
        this.geminiService = geminiService;
        this.analyzers = analyzers;
    }

    private WorkspaceApiKeyEntity authenticateApiKey(HttpServletRequest request, String... allowedRoles) {
        String auth = request.getHeader("Authorization");
        if (auth == null || !auth.startsWith("Bearer ")) {
            throw new ApiException(HttpStatus.UNAUTHORIZED, "Missing Authorization: Bearer <nxr_live_...> header.");
        }
        String raw = auth.substring(7).trim();
        WorkspaceApiKeyEntity key = apiKeyRepo.findByKeyHash(crypto.sha256(raw))
                .orElseThrow(() -> new ApiException(HttpStatus.UNAUTHORIZED, "Invalid API key."));

        if (allowedRoles != null && allowedRoles.length > 0 && !List.of(allowedRoles).contains(key.getRole())) {
            throw new ApiException(HttpStatus.FORBIDDEN, "API key role lacks permission for this endpoint.");
        }
        key.setLastUsedAt(OffsetDateTime.now());
        apiKeyRepo.save(key);
        return key;
    }

    @GetMapping("/context")
    public Map<String, Object> listContextViaApi(HttpServletRequest request) {
        WorkspaceApiKeyEntity key = authenticateApiKey(request);
        List<ContextDocumentEntity> docs = docRepo.findTop50ByWorkspaceIdOrderByCreatedAtDesc(key.getWorkspaceId());
        return Map.of("ok", true, "workspaceId", key.getWorkspaceId().toString(), "count", docs.size(), "documents", docs);
    }

    @PostMapping("/ask")
    public Map<String, Object> askViaApi(@RequestBody Map<String, Object> body, HttpServletRequest request) {
        WorkspaceApiKeyEntity key = authenticateApiKey(request);
        String prompt = body != null && body.get("prompt") instanceof String s ? s.trim() : "";
        if (prompt.length() < 2) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Prompt is required.");
        }
        WorkspaceEntity ws = workspaceRepo.findById(key.getWorkspaceId()).orElse(null);
        List<ContextDocumentEntity> docs = docRepo.findTop50ByWorkspaceIdOrderByCreatedAtDesc(key.getWorkspaceId());
        var res = geminiService.askWorkspaceTracked(
                key.getWorkspaceId(), "api-key:" + key.getName(), "API v1", "fast",
                ws != null ? ws.getName() : "Workspace", ws != null ? ws.getOrganization() : "",
                prompt, docs, List.of()
        );
        if (res.isPresent()) {
            return Map.of("ok", true, "aiPowered", true, "result", res.get());
        }
        return Map.of("ok", true, "aiPowered", false, "result", Map.of(
                "answer", "Matched against " + docs.size() + " workspace documents.",
                "citations", List.of("Workspace ContextOS")
        ));
    }

    @PostMapping("/verify")
    public Map<String, Object> verifyViaApi(@RequestBody Map<String, Object> body, HttpServletRequest request) {
        WorkspaceApiKeyEntity key = authenticateApiKey(request, "admin", "developer");
        String claim = body != null && body.get("claim") instanceof String s ? s.trim() : "";
        if (claim.length() < 3) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Claim is required.");
        }
        List<AnalyzersService.ClaimDoc> docs = docRepo.findTop30ByWorkspaceIdOrderByCreatedAtDesc(key.getWorkspaceId())
                .stream().map(d -> new AnalyzersService.ClaimDoc(d.getTitle(), d.getContent())).toList();
        var res = geminiService.verifyClaimTracked(key.getWorkspaceId(), "api-key:" + key.getName(), claim, docs)
                .orElseGet(() -> analyzers.verifyClaimDeterministically(claim, docs));
        return Map.of("ok", true, "result", res);
    }
}
