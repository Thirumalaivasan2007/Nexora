package ai.nexora.backend.controller;

import ai.nexora.backend.domain.AuditLogEntity;
import ai.nexora.backend.domain.WorkspaceEntity;
import ai.nexora.backend.service.AuthSessionService;
import ai.nexora.backend.service.DatabaseHealthService;
import ai.nexora.backend.service.WorkspaceService;
import ai.nexora.backend.web.GlobalExceptionHandler.ApiException;
import jakarta.servlet.http.HttpServletRequest;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/workspace")
public class WorkspaceController {
    private final AuthSessionService sessionService;
    private final DatabaseHealthService healthService;
    private final WorkspaceService workspaceService;

    public WorkspaceController(
            AuthSessionService sessionService,
            DatabaseHealthService healthService,
            WorkspaceService workspaceService) {
        this.sessionService = sessionService;
        this.healthService = healthService;
        this.workspaceService = workspaceService;
    }

    @GetMapping
    public Map<String, Object> getWorkspace(HttpServletRequest request) {
        AuthSessionService.ActiveSession session = sessionService.requireSession(request);
        DatabaseHealthService.HealthStatus health = healthService.check();
        if (!health.connected()) {
            return Map.of(
                    "persisted", false,
                    "health", health.toMap(),
                    "auditLogs", List.of()
            );
        }

        WorkspaceEntity ws = workspaceService.getWorkspaceForSession(session, null);
        List<AuditLogEntity> logs = "admin".equals(session.role())
                ? workspaceService.getRecentAudits(ws.getId(), 20)
                : List.of();
        return Map.of(
                "persisted", true,
                "health", health.toMap(),
                "workspace", ws,
                "auditLogs", logs
        );
    }

    @PostMapping
    public Map<String, Object> updateWorkspace(@RequestBody Map<String, Object> body, HttpServletRequest request) {
        AuthSessionService.ActiveSession session = sessionService.requireSession(request, "admin");
        String name = str(body.get("name"));
        String organization = str(body.get("organization"));
        String operatorName = str(body.get("operatorName"));
        String operatorRole = str(body.get("operatorRole"));
        List<String> sources = toStringList(body.get("connectedSources"));
        List<String> divisions = toStringList(body.get("activeDivisions"));

        if (name.isEmpty() || organization.isEmpty() || operatorName.isEmpty() || operatorRole.isEmpty()) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Validation failed");
        }

        DatabaseHealthService.HealthStatus health = healthService.check();
        if (!health.connected()) {
            throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE, health.message());
        }

        WorkspaceEntity updated = workspaceService.getWorkspaceForSession(
                session,
                new WorkspaceService.WorkspaceUpdate(name, organization, operatorName, operatorRole, sources, divisions)
        );
        workspaceService.recordAudit(updated.getId(), "Platform",
                "Updated workspace configuration", session.email(),
                Map.of("sources", sources.size(), "divisions", divisions.size()));

        return Map.of("persisted", true, "workspace", updated);
    }

    private static String str(Object o) {
        return o instanceof String s ? s.trim() : "";
    }

    private static List<String> toStringList(Object o) {
        if (!(o instanceof List<?> list)) return List.of();
        List<String> out = new ArrayList<>();
        for (Object item : list) {
            if (item instanceof String s) out.add(s);
        }
        return out;
    }
}
