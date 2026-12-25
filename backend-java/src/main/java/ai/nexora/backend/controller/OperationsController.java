package ai.nexora.backend.controller;

import ai.nexora.backend.service.AuthSessionService;
import ai.nexora.backend.service.DatabaseHealthService;
import ai.nexora.backend.web.GlobalExceptionHandler.ApiException;
import jakarta.servlet.http.HttpServletRequest;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.Locale;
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
    private final HttpClient httpClient = HttpClient.newBuilder()
            .connectTimeout(Duration.ofSeconds(5))
            .build();

    public OperationsController(
            AuthSessionService sessionService,
            DatabaseHealthService healthService) {
        this.sessionService = sessionService;
        this.healthService = healthService;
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

        URI uri;
        try {
            uri = URI.create(raw);
            if (!"https".equalsIgnoreCase(uri.getScheme()) || uri.getHost() == null) {
                throw new IllegalArgumentException("HTTPS required");
            }
        } catch (Exception e) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Only public https:// endpoints or /api/health are permitted.");
        }

        String host = uri.getHost().toLowerCase(Locale.ROOT);
        if ("169.254.169.254".equals(host) || "metadata.google.internal".equals(host)
                || "localhost".equals(host) || "127.0.0.1".equals(host)
                || host.startsWith("10.") || host.startsWith("192.168.")
                || host.matches("^172\\.(1[6-9]|2\\d|3[0-1])\\..*")) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Only public https:// endpoints or /api/health are permitted.");
        }

        try {
            HttpRequest req = HttpRequest.newBuilder()
                    .uri(uri)
                    .timeout(Duration.ofSeconds(5))
                    .method("HEAD", HttpRequest.BodyPublishers.noBody())
                    .build();
            HttpResponse<Void> res = httpClient.send(req, HttpResponse.BodyHandlers.discarding());
            return Map.of(
                    "target", uri.toString(),
                    "ok", res.statusCode() >= 200 && res.statusCode() < 400,
                    "status", res.statusCode(),
                    "latencyMs", System.currentTimeMillis() - started,
                    "detail", "HTTP " + res.statusCode()
            );
        } catch (Exception e) {
            return Map.of(
                    "target", uri.toString(),
                    "ok", false,
                    "status", 0,
                    "latencyMs", System.currentTimeMillis() - started,
                    "detail", e.getMessage() != null ? e.getMessage() : "Endpoint unreachable"
            );
        }
    }
}
