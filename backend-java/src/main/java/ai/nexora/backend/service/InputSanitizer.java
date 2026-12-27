package ai.nexora.backend.service;

import java.util.regex.Pattern;

/**
 * Shared input sanitizer stripping NUL bytes and unsafe control characters while bounding text length.
 */
public final class InputSanitizer {
    private static final Pattern CONTROL_CHARS = Pattern.compile("[\\x00-\\x08\\x0B\\x0C\\x0E-\\x1F\\x7F]");

    private InputSanitizer() {}

    public static String cleanText(Object raw, int maxLen) {
        if (!(raw instanceof String s)) return "";
        String cleaned = CONTROL_CHARS.matcher(s).replaceAll("").trim();
        return cleaned.length() > maxLen ? cleaned.substring(0, maxLen) : cleaned;
    }

    public static String cleanInline(Object raw, int maxLen) {
        String s = cleanText(raw, maxLen);
        return s.replaceAll("[\\r\\n]+", " ").trim();
    }
}
