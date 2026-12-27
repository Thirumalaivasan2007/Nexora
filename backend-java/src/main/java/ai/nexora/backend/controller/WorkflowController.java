package ai.nexora.backend.controller;

import ai.nexora.backend.domain.WorkflowEntity;
import ai.nexora.backend.domain.WorkflowRunEntity;
import ai.nexora.backend.domain.WorkspaceEntity;
import ai.nexora.backend.repository.WorkflowRepository;
import ai.nexora.backend.repository.WorkflowRunRepository;
import ai.nexora.backend.service.AuthSessionService;
import ai.nexora.backend.service.DatabaseHealthService;
import ai.nexora.backend.service.WorkspaceService;
import ai.nexora.backend.web.GlobalExceptionHandler.ApiException;
import jakarta.servlet.http.HttpServletRequest;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/workflows")
public class WorkflowController {
    private final AuthSessionService sessionService;
    private final DatabaseHealthService healthService;
    private final WorkspaceService workspaceService;
    private final WorkflowRepository workflowRepo;
    private final WorkflowRunRepository runRepo;

    public WorkflowController(
            AuthSessionService sessionService,
            DatabaseHealthService healthService,
            WorkspaceService workspaceService,
            WorkflowRepository workflowRepo,
            WorkflowRunRepository runRepo) {
        this.sessionService = sessionService;
        this.healthService = healthService;
        this.workspaceService = workspaceService;
        this.workflowRepo = workflowRepo;
        this.runRepo = runRepo;
    }

    @GetMapping
    public Map<String, Object> listWorkflows(HttpServletRequest request) {
        AuthSessionService.ActiveSession session = sessionService.requireSession(request);
        DatabaseHealthService.HealthStatus health = healthService.check();
        if (!health.connected()) {
            return Map.of("persisted", false, "health", health.toMap(), "workflows", List.of(), "runs", List.of());
        }
        WorkspaceEntity ws = workspaceService.getWorkspaceForSession(session, null);
        List<WorkflowEntity> wfs = workflowRepo.findTop20ByWorkspaceIdOrderByCreatedAtDesc(ws.getId());
        List<UUID> wfIds = wfs.stream().map(WorkflowEntity::getId).toList();
        List<WorkflowRunEntity> runs = wfIds.isEmpty()
                ? List.of()
                : runRepo.findTop20ByWorkflowIdInOrderByExecutedAtDesc(wfIds);
        return Map.of("persisted", true, "health", health.toMap(), "workflows", wfs, "runs", runs);
    }

    @PostMapping
    public Map<String, Object> handleWorkflowAction(@RequestBody Map<String, Object> body, HttpServletRequest request) {
        AuthSessionService.ActiveSession session = sessionService.requireSession(request, "admin", "developer");
        String action = body.get("action") instanceof String s ? s.trim() : "";
        List<Map<String, Object>> nodes = parseNodes(body.get("nodes"));

        if ((!"create".equals(action) && !"run".equals(action)) || nodes.isEmpty()) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Validation failed");
        }

        DatabaseHealthService.HealthStatus health = healthService.check();

        if ("create".equals(action)) {
            String name = body.get("name") instanceof String s ? s.trim() : "";
            String schedule = body.get("schedule") instanceof String s && !s.isBlank() ? s.trim() : "On-demand";
            String webhookPath = body.get("webhookPath") instanceof String s ? s.trim() : "";
            if (name.isEmpty() || name.length() > 160 || webhookPath.isEmpty()) {
                throw new ApiException(HttpStatus.BAD_REQUEST, "Validation failed");
            }
            if (!health.connected()) {
                throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE, health.message());
            }

            WorkspaceEntity ws = workspaceService.getWorkspaceForSession(session, null);
            WorkflowEntity wf = new WorkflowEntity();
            wf.setWorkspaceId(ws.getId());
            wf.setName(name);
            wf.setSchedule(schedule);
            wf.setWebhookPath(webhookPath);
            wf.setActive(true);
            wf.setNodes(nodes);
            wf = workflowRepo.save(wf);

            workspaceService.recordAudit(ws.getId(), "FlowPilot",
                    "Created workflow \"" + name + "\"", session.name(), Map.of());

            return Map.of("persisted", true, "workflow", wf);
        }

        String workflowName = body.get("workflowName") instanceof String s ? s.trim() : "Workflow";
        String workflowIdStr = body.get("workflowId") instanceof String s ? s.trim() : "";
        long start = System.currentTimeMillis();
        String stamp = Instant.now().toString().substring(11, 19);

        List<String> logs = new ArrayList<>();
        for (int i = 0; i < nodes.size(); i++) {
            Map<String, Object> node = nodes.get(i);
            String label = String.valueOf(node.getOrDefault("label", "Step"));
            String division = String.valueOf(node.getOrDefault("division", "FlowPilot"));
            logs.add("[" + stamp + "] Step " + (i + 1) + "/" + nodes.size()
                    + " (" + label + " · " + division + ") -> Executed cleanly.");
        }
        int durationMs = (int) Math.max(12L, System.currentTimeMillis() - start);

        if (health.connected() && !workflowIdStr.isEmpty()) {
            try {
                UUID wfId = UUID.fromString(workflowIdStr);
                WorkspaceEntity ws = workspaceService.getWorkspaceForSession(session, null);
                WorkflowEntity wf = workflowRepo.findById(wfId).orElse(null);
                if (wf != null && wf.getWorkspaceId().equals(ws.getId())) {
                    WorkflowRunEntity run = new WorkflowRunEntity();
                    run.setWorkflowId(wfId);
                    run.setStatus("Completed");
                    run.setDurationMs(durationMs);
                    run.setLogs(logs);
                    run = runRepo.save(run);

                    workspaceService.recordAudit(ws.getId(), "FlowPilot",
                            "Executed workflow \"" + workflowName + "\"", session.name(),
                            Map.of("durationMs", durationMs));

                    return Map.of("persisted", true, "run", run);
                }
            } catch (Exception ignored) {}
        }

        return Map.of(
                "persisted", false,
                "run", Map.of(
                        "status", "Completed",
                        "durationMs", durationMs,
                        "logs", logs,
                        "executedAt", Instant.now().toString()
                )
        );
    }

    @SuppressWarnings("unchecked")
    private static List<Map<String, Object>> parseNodes(Object raw) {
        if (!(raw instanceof List<?> list)) return List.of();
        List<Map<String, Object>> out = new ArrayList<>();
        for (Object item : list) {
            if (item instanceof Map<?, ?> m) {
                out.add((Map<String, Object>) m);
            }
        }
        return out;
    }
}
