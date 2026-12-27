package ai.nexora.backend.web;

import ai.nexora.backend.service.AuthRateLimitService;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

/**
 * Global per-IP sliding-window rate limiter protecting /api/** routes.
 */
@Component
public class RateLimitFilter extends OncePerRequestFilter {
    private final AuthRateLimitService rateLimit;

    public RateLimitFilter(AuthRateLimitService rateLimit) {
        this.rateLimit = rateLimit;
    }

    @Override
    protected void doFilterInternal(
            HttpServletRequest request,
            HttpServletResponse response,
            FilterChain filterChain) throws ServletException, IOException {
        String uri = request.getRequestURI();
        if (uri == null || !uri.startsWith("/api/")) {
            filterChain.doFilter(request, response);
            return;
        }

        // Exempt readiness health pings and read-only session checks from strict write throttling
        if ("/api/health".equals(uri) || ("GET".equalsIgnoreCase(request.getMethod()) && "/api/auth/session".equals(uri))) {
            filterChain.doFilter(request, response);
            return;
        }

        String ip = rateLimit.extractClientIp(request);
        boolean isAuthRoute = uri.startsWith("/api/auth/");
        String bucket = (isAuthRoute ? "auth:" : "api:") + ip;
        int limitPerMinute = isAuthRoute ? 100 : 180;

        if (!rateLimit.allowGlobalApiRequest(bucket, limitPerMinute)) {
            response.setStatus(429);
            response.setContentType("application/json");
            response.setHeader("Retry-After", "60");
            response.getWriter().write("{\"error\":\"Too many requests. Please wait a minute and retry.\"}");
            return;
        }

        filterChain.doFilter(request, response);
    }
}
