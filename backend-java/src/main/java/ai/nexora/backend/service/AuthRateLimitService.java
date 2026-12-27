package ai.nexora.backend.service;

import ai.nexora.backend.web.GlobalExceptionHandler.ApiException;
import jakarta.servlet.http.HttpServletRequest;
import java.util.ArrayDeque;
import java.util.Deque;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;

/**
 * In-memory sliding-window rate limiter and failed-password lockout guard.
 */
@Service
public class AuthRateLimitService {
    private static final long OTP_COOLDOWN_MS = 25_000L;
    private static final long OTP_WINDOW_MS = 15 * 60_000L;
    private static final int MAX_OTP_SENDS_PER_KEY = 5;
    private static final int MAX_OTP_SENDS_PER_IP = 25;

    private static final long PASSWORD_WINDOW_MS = 15 * 60_000L;
    private static final long LOCKOUT_DURATION_MS = 15 * 60_000L;
    private static final int MAX_FAILED_PASSWORDS = 5;

    private final Map<String, Long> lastOtpSentAt = new ConcurrentHashMap<>();
    private final Map<String, Deque<Long>> otpWindowByKey = new ConcurrentHashMap<>();
    private final Map<String, Deque<Long>> otpWindowByIp = new ConcurrentHashMap<>();

    private final Map<String, Deque<Long>> failedPasswordWindow = new ConcurrentHashMap<>();
    private final Map<String, Long> lockedUntilByEmail = new ConcurrentHashMap<>();

    private final Map<String, Deque<Long>> apiRequestsByBucket = new ConcurrentHashMap<>();

    public String extractClientIp(HttpServletRequest request) {
        if (request == null) return "unknown";
        String xff = request.getHeader("X-Forwarded-For");
        if (xff != null && !xff.isBlank()) {
            String first = xff.split(",")[0].trim();
            if (!first.isEmpty()) return first;
        }
        String realIp = request.getHeader("X-Real-IP");
        if (realIp != null && !realIp.isBlank()) return realIp.trim();
        return request.getRemoteAddr() != null ? request.getRemoteAddr() : "unknown";
    }

    public void assertOtpSendAllowed(String emailPurposeKey, String clientIp) {
        long now = System.currentTimeMillis();
        String normKey = emailPurposeKey.trim().toLowerCase();

        Long lastSent = lastOtpSentAt.get(normKey);
        if (lastSent != null && (now - lastSent) < OTP_COOLDOWN_MS) {
            long waitSec = Math.max(1L, (OTP_COOLDOWN_MS - (now - lastSent) + 999L) / 1000L);
            throw new ApiException(HttpStatus.TOO_MANY_REQUESTS,
                    "Please wait " + waitSec + "s before requesting another verification code.");
        }

        if (!allowInWindow(otpWindowByKey, normKey, OTP_WINDOW_MS, MAX_OTP_SENDS_PER_KEY, now)) {
            throw new ApiException(HttpStatus.TOO_MANY_REQUESTS,
                    "Too many verification code requests for this email. Wait 15 minutes and try again.");
        }

        if (clientIp != null && !clientIp.isBlank()
                && !allowInWindow(otpWindowByIp, clientIp, OTP_WINDOW_MS, MAX_OTP_SENDS_PER_IP, now)) {
            throw new ApiException(HttpStatus.TOO_MANY_REQUESTS,
                    "Too many OTP requests from this network address. Try again later.");
        }

        lastOtpSentAt.put(normKey, now);
    }

    public void assertLoginAllowed(String email) {
        String norm = email.trim().toLowerCase();
        Long lockedUntil = lockedUntilByEmail.get(norm);
        long now = System.currentTimeMillis();
        if (lockedUntil != null) {
            if (lockedUntil > now) {
                long mins = Math.max(1L, (lockedUntil - now + 59_999L) / 60_000L);
                throw new ApiException(HttpStatus.TOO_MANY_REQUESTS,
                        "Account temporarily locked after multiple failed password attempts. "
                                + "Try again in " + mins + " minute(s) or reset your password.");
            }
            lockedUntilByEmail.remove(norm);
        }
    }

    public void recordFailedPassword(String email) {
        long now = System.currentTimeMillis();
        String norm = email.trim().toLowerCase();
        Deque<Long> q = failedPasswordWindow.computeIfAbsent(norm, k -> new ArrayDeque<>());
        synchronized (q) {
            prune(q, now - PASSWORD_WINDOW_MS);
            q.addLast(now);
            if (q.size() >= MAX_FAILED_PASSWORDS) {
                lockedUntilByEmail.put(norm, now + LOCKOUT_DURATION_MS);
                q.clear();
            }
        }
    }

    public void clearFailedPassword(String email) {
        String norm = email.trim().toLowerCase();
        failedPasswordWindow.remove(norm);
        lockedUntilByEmail.remove(norm);
    }

    public boolean allowGlobalApiRequest(String bucketKey, int maxPerMinute) {
        long now = System.currentTimeMillis();
        return allowInWindow(apiRequestsByBucket, bucketKey, 60_000L, maxPerMinute, now);
    }

    private boolean allowInWindow(
            Map<String, Deque<Long>> store,
            String key,
            long windowMs,
            int maxAllowed,
            long now) {
        Deque<Long> q = store.computeIfAbsent(key, k -> new ArrayDeque<>());
        synchronized (q) {
            prune(q, now - windowMs);
            if (q.size() >= maxAllowed) {
                return false;
            }
            q.addLast(now);
            return true;
        }
    }

    private void prune(Deque<Long> q, long cutoff) {
        while (!q.isEmpty() && q.peekFirst() < cutoff) {
            q.pollFirst();
        }
    }
}
