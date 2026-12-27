package ai.nexora.backend.controller;

import ai.nexora.backend.service.AuthSessionService;
import ai.nexora.backend.service.DatabaseHealthService;
import ai.nexora.backend.service.PublicHttpClientService;
import ai.nexora.backend.web.GlobalExceptionHandler.ApiException;
import jakarta.servlet.http.HttpServletRequest;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/operations")
public class OperationsController {
    private final AuthSessionService sessionService;
    private final DatabaseHealthService healthService;
    private final PublicHttpClientService httpService;

    public OperationsController(
            AuthSessionService sessionService,
            DatabaseHealthService healthService,
            PublicHttpClientService httpService) {
        this.sessionService = sessionService;
        this.healthService = healthService;
        this.httpService = httpService;
    }

    @PostMapping("/probe")
    public Map<String, Object> probe(@RequestBody Map<String, Object> body, HttpServletRequest request) {
        sessionService.requireSession(request, "admin", "developer");
        String raw = body.get("url") instanceof String s ? s.trim() : "";
        if (raw.isEmpty() || raw.length() > 500) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Invalid URL payload");
        }

        long started = System.currentTimeMillis();
        if ("/api/health".equals(raw) || "internal://database".equals(raw)) {
            DatabaseHealthService.HealthStatus db = healthService.check();
            return Map.of(
                    "target", raw,
                    "ok", db.connected(),
                    "status", db.connected() ? 200 : 503,
                    "latencyMs", System.currentTimeMillis() - started,
                    "detail", db.message()
            );
        }

        Map<String, Object> res = httpService.executeRequest(raw, "HEAD", Map.of(), "");
        return Map.of(
                "target", res.get("target"),
                "ok", res.get("ok"),
                "status", res.get("status"),
                "latencyMs", res.get("latencyMs"),
                "detail", Boolean.TRUE.equals(res.get("ok"))
                        ? "HTTP " + res.get("status")
                        : String.valueOf(res.get("body"))
        );
    }
}
