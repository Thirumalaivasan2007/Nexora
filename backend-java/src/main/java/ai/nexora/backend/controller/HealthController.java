package ai.nexora.backend.controller;

import ai.nexora.backend.service.DatabaseHealthService;
import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/health")
public class HealthController {
    private static final Logger log = LoggerFactory.getLogger(HealthController.class);
    private final DatabaseHealthService healthService;

    public HealthController(DatabaseHealthService healthService) {
        this.healthService = healthService;
    }

    @GetMapping
    public Map<String, Object> getHealth() {
        return healthService.check().toMap();
    }

    @PostMapping("/client-error")
    public Map<String, Object> reportClientError(@RequestBody(required = false) Map<String, Object> body) {
        String msg = body != null && body.get("message") instanceof String s
                ? s.replaceAll("[\\r\\n]+", " ").trim()
                : "Unknown client error";
        if (msg.length() > 300) msg = msg.substring(0, 300);
        String path = body != null && body.get("path") instanceof String s
                ? s.replaceAll("[\\r\\n]+", " ").trim()
                : "/";
        if (path.length() > 120) path = path.substring(0, 120);
        log.warn("[CLIENT-ERROR] path={} message={}", path, msg);
        return Map.of("ok", true);
    }
}
