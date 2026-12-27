package ai.nexora.backend.service;

import ai.nexora.backend.web.GlobalExceptionHandler.ApiException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.LinkedHashMap;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;

/**
 * Shared SSRF-safe public HTTPS client reused by Operations Probe, Developer API Tester, and FlowPilot API Automation.
 */
@Service
public class PublicHttpClientService {
    private static final Set<String> ALLOWED_METHODS = Set.of("GET", "POST", "PUT", "PATCH", "DELETE", "HEAD");
    private final HttpClient httpClient = HttpClient.newBuilder()
            .connectTimeout(Duration.ofSeconds(6))
            .build();

    public URI validatePublicHttpsUri(String raw) {
        URI uri;
        try {
            uri = URI.create(raw != null ? raw.trim() : "");
            if (!"https".equalsIgnoreCase(uri.getScheme()) || uri.getHost() == null) {
                throw new IllegalArgumentException("HTTPS required");
            }
        } catch (Exception e) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Only public https:// URLs are permitted.");
        }

        String host = uri.getHost().toLowerCase(Locale.ROOT);
        if ("169.254.169.254".equals(host) || "metadata.google.internal".equals(host)
                || "localhost".equals(host) || "127.0.0.1".equals(host) || "::1".equals(host)
                || host.endsWith(".local") || host.endsWith(".internal")
                || host.startsWith("10.") || host.startsWith("192.168.")
                || host.matches("^172\\.(1[6-9]|2\\d|3[0-1])\\..*")) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Private/internal network hosts are blocked.");
        }
        return uri;
    }

    public Map<String, Object> executeRequest(
            String rawUrl,
            String method,
            Map<String, String> headers,
            String body) {
        URI uri = validatePublicHttpsUri(rawUrl);
        String upperMethod = method != null ? method.trim().toUpperCase(Locale.ROOT) : "GET";
        if (!ALLOWED_METHODS.contains(upperMethod)) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Unsupported HTTP method: " + upperMethod);
        }

        long started = System.currentTimeMillis();
        try {
            HttpRequest.Builder builder = HttpRequest.newBuilder()
                    .uri(uri)
                    .timeout(Duration.ofSeconds(10));

            if (headers != null) {
                for (Map.Entry<String, String> e : headers.entrySet()) {
                    if (e.getKey() != null && !e.getKey().isBlank() && e.getValue() != null
                            && !"host".equalsIgnoreCase(e.getKey())) {
                        builder.header(e.getKey().trim(), e.getValue());
                    }
                }
            }

            if ("GET".equals(upperMethod) || "HEAD".equals(upperMethod) || "DELETE".equals(upperMethod)) {
                builder.method(upperMethod, HttpRequest.BodyPublishers.noBody());
            } else {
                String payload = body != null ? body : "";
                builder.method(upperMethod, HttpRequest.BodyPublishers.ofString(payload, StandardCharsets.UTF_8));
            }

            HttpResponse<String> res = httpClient.send(builder.build(), HttpResponse.BodyHandlers.ofString());
            String respBody = res.body() != null ? res.body() : "";
            if (respBody.length() > 16_000) respBody = respBody.substring(0, 16_000) + "...(truncated)";

            Map<String, Object> out = new LinkedHashMap<>();
            out.put("ok", res.statusCode() >= 200 && res.statusCode() < 400);
            out.put("target", uri.toString());
            out.put("method", upperMethod);
            out.put("status", res.statusCode());
            out.put("latencyMs", System.currentTimeMillis() - started);
            out.put("body", respBody);
            return out;
        } catch (Exception e) {
            Map<String, Object> out = new LinkedHashMap<>();
            out.put("ok", false);
            out.put("target", uri.toString());
            out.put("method", upperMethod);
            out.put("status", 0);
            out.put("latencyMs", System.currentTimeMillis() - started);
            out.put("body", e.getMessage() != null ? e.getMessage() : "Request failed");
            return out;
        }
    }
}
