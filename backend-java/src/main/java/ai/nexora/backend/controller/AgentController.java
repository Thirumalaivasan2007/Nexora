package ai.nexora.backend.controller;

import ai.nexora.backend.domain.AgentEntity;
import ai.nexora.backend.domain.AgentRunEntity;
import ai.nexora.backend.domain.ContextDocumentEntity;
import ai.nexora.backend.repository.AgentRepository;
import ai.nexora.backend.repository.AgentRunRepository;
import ai.nexora.backend.repository.ContextDocumentRepository;
import ai.nexora.backend.service.AnalyzersService;
import ai.nexora.backend.service.AuthSessionService;
import ai.nexora.backend.service.GeminiService;
import ai.nexora.backend.service.WorkspaceService;
import ai.nexora.backend.web.GlobalExceptionHandler.ApiException;
import jakarta.servlet.http.HttpServletRequest;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/agents")
public class AgentController {
    private final AuthSessionService sessionService;
    private final AgentRepository agentRepo;
    private final AgentRunRepository runRepo;
    private final ContextDocumentRepository docRepo;
    private final AnalyzersService analyzers;
    private final GeminiService geminiService;
    private final WorkspaceService workspaceService;

    private static final List<Map<String, String>> MARKETPLACE_TEMPLATES = List.of(
            Map.of("name", "Security Auditor Agent", "role", "Secret & Vulnerability Reviewer",
                    "permission", "Read-Only", "model", "gemini-3.5-flash",
                    "systemPrompt", "Inspect code artifacts for hardcoded secrets, auth bypasses, and SQL injection patterns."),
            Map.of("name", "Architecture Planner Agent", "role", "System Designer",
                    "permission", "Propose Actions", "model", "gemini-3.5-flash",
                    "systemPrompt", "Break down product specs into clean API contracts, database tables, and dependency plans."),
            Map.of("name", "Verification Critic Agent", "role", "Fact & Citation Checker",
                    "permission", "Read-Only", "model", "gemini-3.5-flash-lite",
                    "systemPrompt", "Cross-check technical claims strictly against ContextOS documents and flag hallucinations.")
    );

    public AgentController(
            AuthSessionService sessionService,
            AgentRepository agentRepo,
            AgentRunRepository runRepo,
            ContextDocumentRepository docRepo,
            AnalyzersService analyzers,
            GeminiService geminiService,
            WorkspaceService workspaceService) {
        this.sessionService = sessionService;
        this.agentRepo = agentRepo;
        this.runRepo = runRepo;
        this.docRepo = docRepo;
        this.analyzers = analyzers;
        this.geminiService = geminiService;
        this.workspaceService = workspaceService;
    }

    @GetMapping
    public Map<String, Object> listAgents(HttpServletRequest request) {
        AuthSessionService.ActiveSession session = sessionService.requireSession(request);
        List<AgentEntity> agents = agentRepo.findTop50ByWorkspaceIdOrderByCreatedAtDesc(session.workspaceId());
        List<AgentRunEntity> runs = runRepo.findTop30ByWorkspaceIdOrderByCreatedAtDesc(session.workspaceId());
        return Map.of("agents", agents, "runs", runs, "templates", MARKETPLACE_TEMPLATES);
    }

    @PostMapping
    public Map<String, Object> createAgent(@RequestBody Map<String, Object> body, HttpServletRequest request) {
        AuthSessionService.ActiveSession session = sessionService.requireSession(request, "admin", "developer");
        String name = str(body.get("name"));
        String role = str(body.get("role"));
        String systemPrompt = str(body.get("systemPrompt"));
        String model = str(body.get("model"));
        String permission = str(body.get("permission"));

        if (name.length() < 2 || role.length() < 2) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Provide agent name and role.");
        }

        AgentEntity entity = new AgentEntity();
        entity.setWorkspaceId(session.workspaceId());
        entity.setName(name);
        entity.setRole(role);
        entity.setSystemPrompt(systemPrompt);
        entity.setModel(model.isEmpty() ? "gemini-3.5-flash-lite" : model);
        entity.setPermission(permission.isEmpty() ? "Read-Only" : permission);
        entity.setStatus("Active");
        entity = agentRepo.save(entity);

        workspaceService.recordAudit(session.workspaceId(), "AgentOS",
                "Created agent \"" + name + "\" (" + role + ")", session.email(), Map.of());

        return Map.of("ok", true, "agent", entity);
    }

    @DeleteMapping
    public Map<String, Object> deleteAgent(@RequestParam String id, HttpServletRequest request) {
        AuthSessionService.ActiveSession session = sessionService.requireSession(request, "admin", "developer");
        UUID aid = UUID.fromString(id.trim());
        AgentEntity agent = agentRepo.findById(aid)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Agent not found."));
        if (!agent.getWorkspaceId().equals(session.workspaceId())) {
            throw new ApiException(HttpStatus.FORBIDDEN, "Access denied.");
        }
        agentRepo.deleteById(aid);
        return Map.of("ok", true);
    }

    @PostMapping("/orchestrate")
    public Map<String, Object> orchestrate(@RequestBody Map<String, Object> body, HttpServletRequest request) {
        AuthSessionService.ActiveSession session = sessionService.requireSession(request, "admin", "developer");
        String goal = str(body.get("goal"));
        if (goal.length() < 3 || goal.length() > 3000) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Provide an orchestration goal.");
        }

        long started = System.currentTimeMillis();
        List<AgentEntity> activeAgents = agentRepo.findTop50ByWorkspaceIdOrderByCreatedAtDesc(session.workspaceId());
        List<ContextDocumentEntity> docs = docRepo.findTop50ByWorkspaceIdOrderByCreatedAtDesc(session.workspaceId());

        List<String> agentNames = activeAgents.isEmpty()
                ? List.of("Planner Agent", "Security Scanner", "VeriFlow Critic")
                : activeAgents.stream().map(AgentEntity::getName).limit(5).toList();

        List<String> logs = new ArrayList<>();
        logs.add("[Task Planner] Decomposed goal across " + agentNames.size() + " agent(s): " + String.join(", ", agentNames));

        List<AnalyzersService.CodeArtifactInput> artifacts = docs.stream()
                .map(d -> new AnalyzersService.CodeArtifactInput(d.getTitle(), d.getContent()))
                .toList();
        AnalyzersService.RepoScanResult scan = analyzers.scanWorkspaceArtifacts("Workspace Corpus", artifacts);
        logs.add("[Security & Analyzer] Inspected " + scan.fileCount() + " workspace artifacts (" + scan.secretFindings().size() + " secret alerts).");

        var aiOpt = geminiService.askWorkspaceTracked(
                session.workspaceId(), session.email(), "AgentOS", "balanced",
                "AgentOS Workspace", "Multi-Agent Orchestrator",
                "Act as a coordinated multi-agent team (" + String.join(", ", agentNames) + "). Execute this mission step-by-step: " + goal,
                docs, List.of()
        );

        String summary;
        if (aiOpt.isPresent()) {
            summary = aiOpt.get().answer();
            logs.add("[Gemini Orchestrator (" + aiOpt.get().model() + ")] Synthesized team result (" + aiOpt.get().confidence() + "% confidence).");
            for (String step : aiOpt.get().suggestedSteps()) {
                logs.add("[Sub-task Action] " + step);
            }
        } else {
            summary = "Orchestrated across " + scan.fileCount() + " workspace documents for goal: \"" + goal + "\".";
            logs.add("[Deterministic Orchestrator] " + summary);
        }

        AgentRunEntity run = new AgentRunEntity();
        run.setWorkspaceId(session.workspaceId());
        run.setGoal(goal);
        run.setAgentNames(agentNames);
        run.setStatus("Completed");
        run.setOutputSummary(summary);
        run.setLogs(logs);
        run.setDurationMs((int) Math.max(1, System.currentTimeMillis() - started));
        run = runRepo.save(run);

        workspaceService.recordAudit(session.workspaceId(), "AgentOS",
                "Executed multi-agent mission: " + (goal.length() > 48 ? goal.substring(0, 48) + "..." : goal),
                session.email(), Map.of("agents", agentNames.size()));

        return Map.of("ok", true, "run", run, "aiPowered", aiOpt.isPresent());
    }

    private static String str(Object o) {
        return o instanceof String s ? s.trim() : "";
    }
}
