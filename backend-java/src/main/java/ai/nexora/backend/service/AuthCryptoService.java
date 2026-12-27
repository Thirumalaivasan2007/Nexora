package ai.nexora.backend.service;

import ai.nexora.backend.config.NexoraProperties;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.google.zxing.BarcodeFormat;
import com.google.zxing.client.j2se.MatrixToImageWriter;
import com.google.zxing.common.BitMatrix;
import com.google.zxing.qrcode.QRCodeWriter;
import java.io.ByteArrayOutputStream;
import java.net.URLEncoder;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Base64;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.OptionalLong;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import org.bouncycastle.crypto.generators.SCrypt;
import org.springframework.stereotype.Service;

@Service
public class AuthCryptoService {
    public static final String SESSION_COOKIE = "nexora_session";
    public static final String MFA_PENDING_COOKIE = "nexora_mfa_pending";
    public static final String OAUTH_STATE_COOKIE = "nexora_oauth_state";

    private static final String BASE32_CHARS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
    private static final SecureRandom RANDOM = new SecureRandom();
    private static final Base64.Encoder B64_URL = Base64.getUrlEncoder().withoutPadding();
    private static final Base64.Decoder B64_URL_DEC = Base64.getUrlDecoder();

    private final NexoraProperties properties;
    private final ObjectMapper objectMapper;
    private volatile byte[] cachedSecret;

    public record SessionPayload(
            String sub,
            String wid,
            String email,
            String name,
            String role,
            String provider,
            boolean mfaVerified,
            String tid
    ) {}

    public record MfaPendingPayload(
            String sub,
            String email,
            String provider
    ) {}

    public AuthCryptoService(NexoraProperties properties, ObjectMapper objectMapper) {
        this.properties = properties;
        this.objectMapper = objectMapper;
    }

    private byte[] getJwtSecret() {
        String envSecret = properties.getAuthSecret();
        if (envSecret != null && envSecret.trim().length() >= 16) {
            return envSecret.trim().getBytes(StandardCharsets.UTF_8);
        }
        if (cachedSecret != null) return cachedSecret;

        Path secretPath = Paths.get(properties.getWorkspaceRoot(), "data", ".nexora-auth-secret");
        try {
            if (Files.isRegularFile(secretPath)) {
                String stored = Files.readString(secretPath, StandardCharsets.UTF_8).trim();
                if (stored.length() >= 32) {
                    cachedSecret = stored.getBytes(StandardCharsets.UTF_8);
                    return cachedSecret;
                }
            }
            Files.createDirectories(secretPath.getParent());
            byte[] rand = new byte[32];
            RANDOM.nextBytes(rand);
            String hex = toHex(rand);
            Files.writeString(secretPath, hex, StandardCharsets.UTF_8);
            cachedSecret = hex.getBytes(StandardCharsets.UTF_8);
            return cachedSecret;
        } catch (Exception e) {
            cachedSecret = "nexora-ephemeral-dev-fallback-key-change-in-env"
                    .getBytes(StandardCharsets.UTF_8);
            return cachedSecret;
        }
    }

    public String hashPassword(String password) {
        byte[] saltBytes = new byte[16];
        RANDOM.nextBytes(saltBytes);
        String saltHex = toHex(saltBytes);
        byte[] derived = SCrypt.generate(
                password.getBytes(StandardCharsets.UTF_8),
                saltHex.getBytes(StandardCharsets.UTF_8),
                16384, 8, 1, 64
        );
        return saltHex + ":" + toHex(derived);
    }

    public boolean verifyPassword(String password, String storedHash) {
        if (password == null || storedHash == null) return false;
        String[] parts = storedHash.split(":");
        if (parts.length != 2) return false;
        String saltHex = parts[0];
        byte[] expected = fromHex(parts[1]);
        if (expected == null) return false;
        byte[] actual = SCrypt.generate(
                password.getBytes(StandardCharsets.UTF_8),
                saltHex.getBytes(StandardCharsets.UTF_8),
                16384, 8, 1, 64
        );
        return MessageDigest.isEqual(actual, expected);
    }

    public String sha256(String input) {
        try {
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            return toHex(md.digest(input.getBytes(StandardCharsets.UTF_8)));
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }

    public String sha256UrlSafeBase64(String input) {
        try {
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            return B64_URL.encodeToString(md.digest(input.getBytes(StandardCharsets.US_ASCII)));
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }

    public String randomHex(int numBytes) {
        byte[] bytes = new byte[numBytes];
        RANDOM.nextBytes(bytes);
        return toHex(bytes);
    }

    public String randomBase64Url(int numBytes) {
        byte[] bytes = new byte[numBytes];
        RANDOM.nextBytes(bytes);
        return B64_URL.encodeToString(bytes);
    }

    public String generateNumericOtp(int digits) {
        int max = (int) Math.pow(10, digits);
        int val = RANDOM.nextInt(max);
        return String.format("%0" + digits + "d", val);
    }

    public List<String> generateRecoveryCodes(int count) {
        List<String> list = new ArrayList<>();
        for (int i = 0; i < count; i++) {
            byte[] a = new byte[2];
            byte[] b = new byte[2];
            RANDOM.nextBytes(a);
            RANDOM.nextBytes(b);
            list.add(toHex(a).toUpperCase() + "-" + toHex(b).toUpperCase());
        }
        return list;
    }

    public String signSessionJwt(SessionPayload payload) {
        long now = Instant.now().getEpochSecond();
        Map<String, Object> claims = new LinkedHashMap<>();
        claims.put("sub", payload.sub());
        if (payload.wid() != null && !payload.wid().isBlank()) {
            claims.put("wid", payload.wid());
        }
        claims.put("email", payload.email());
        claims.put("name", payload.name());
        claims.put("role", payload.role());
        claims.put("provider", payload.provider());
        claims.put("mfaVerified", payload.mfaVerified());
        claims.put("tid", payload.tid());
        claims.put("iat", now);
        claims.put("exp", now + 7L * 24 * 60 * 60);
        return signHs256Jwt(claims);
    }

    public SessionPayload verifySessionJwt(String token) {
        JsonNode claims = verifyHs256Jwt(token);
        if (claims == null) return null;
        String sub = textOrNull(claims, "sub");
        String wid = textOrNull(claims, "wid");
        String email = textOrNull(claims, "email");
        String name = textOrNull(claims, "name");
        String role = textOrNull(claims, "role");
        if (sub == null || email == null || name == null ||
                (!"admin".equals(role) && !"developer".equals(role) && !"viewer".equals(role))) {
            return null;
        }
        String provider = textOrNull(claims, "provider");
        String tid = textOrNull(claims, "tid");
        boolean mfaVerified = claims.path("mfaVerified").asBoolean(false);
        return new SessionPayload(
                sub,
                wid != null ? wid : "",
                email, name, role,
                provider != null ? provider : "password",
                mfaVerified,
                tid != null ? tid : ""
        );
    }

    public String signMfaPendingJwt(MfaPendingPayload payload) {
        long now = Instant.now().getEpochSecond();
        Map<String, Object> claims = new LinkedHashMap<>();
        claims.put("sub", payload.sub());
        claims.put("email", payload.email());
        claims.put("provider", payload.provider());
        claims.put("stage", "mfa_pending");
        claims.put("iat", now);
        claims.put("exp", now + 600L);
        return signHs256Jwt(claims);
    }

    public MfaPendingPayload verifyMfaPendingJwt(String token) {
        JsonNode claims = verifyHs256Jwt(token);
        if (claims == null) return null;
        if (!"mfa_pending".equals(textOrNull(claims, "stage"))) return null;
        String sub = textOrNull(claims, "sub");
        String email = textOrNull(claims, "email");
        if (sub == null || email == null) return null;
        String provider = textOrNull(claims, "provider");
        return new MfaPendingPayload(sub, email, provider != null ? provider : "password");
    }

    private String signHs256Jwt(Map<String, Object> claims) {
        try {
            String header = B64_URL.encodeToString("{\"alg\":\"HS256\"}".getBytes(StandardCharsets.UTF_8));
            String body = B64_URL.encodeToString(objectMapper.writeValueAsBytes(claims));
            String signingInput = header + "." + body;
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(getJwtSecret(), "HmacSHA256"));
            String sig = B64_URL.encodeToString(mac.doFinal(signingInput.getBytes(StandardCharsets.US_ASCII)));
            return signingInput + "." + sig;
        } catch (Exception e) {
            throw new IllegalStateException("JWT signing failed", e);
        }
    }

    private JsonNode verifyHs256Jwt(String token) {
        if (token == null || token.isBlank()) return null;
        try {
            String[] parts = token.split("\\.");
            if (parts.length != 3) return null;
            String signingInput = parts[0] + "." + parts[1];
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(getJwtSecret(), "HmacSHA256"));
            byte[] expectedSig = mac.doFinal(signingInput.getBytes(StandardCharsets.US_ASCII));
            byte[] actualSig = B64_URL_DEC.decode(parts[2]);
            if (!MessageDigest.isEqual(expectedSig, actualSig)) return null;

            JsonNode header = objectMapper.readTree(B64_URL_DEC.decode(parts[0]));
            if (!"HS256".equals(header.path("alg").asText())) return null;

            JsonNode payload = objectMapper.readTree(B64_URL_DEC.decode(parts[1]));
            long exp = payload.path("exp").asLong(0);
            if (exp > 0 && Instant.now().getEpochSecond() >= exp) return null;
            return payload;
        } catch (Exception e) {
            return null;
        }
    }

    // ── TOTP 2FA (RFC 6238 SHA1, 6 digits, 30s period) ───────────────────

    public String generateBase32Secret(int numBytes) {
        byte[] bytes = new byte[numBytes];
        RANDOM.nextBytes(bytes);
        return encodeBase32(bytes);
    }

    public String buildOtpAuthUri(String email, String secretBase32) {
        String encodedIssuer = URLEncoder.encode("NEXORA", StandardCharsets.UTF_8).replace("+", "%20");
        String encodedLabel = URLEncoder.encode("NEXORA:" + email, StandardCharsets.UTF_8).replace("+", "%20");
        return "otpauth://totp/" + encodedLabel
                + "?secret=" + secretBase32
                + "&issuer=" + encodedIssuer
                + "&algorithm=SHA1&digits=6&period=30";
    }

    public boolean verifyTotpToken(String secretBase32, String code) {
        return verifyTotpBucket(secretBase32, code).isPresent();
    }

    public OptionalLong verifyTotpBucket(String secretBase32, String code) {
        if (secretBase32 == null || code == null) return OptionalLong.empty();
        String clean = code.replaceAll("\\s+", "");
        if (!clean.matches("\\d{6}")) return OptionalLong.empty();

        byte[] key = decodeBase32(secretBase32);
        if (key == null || key.length == 0) return OptionalLong.empty();

        long currentBucket = Instant.now().getEpochSecond() / 30L;
        if (matchesTotpBucket(key, currentBucket, clean)) {
            return OptionalLong.of(currentBucket);
        }
        return OptionalLong.empty();
    }

    private boolean matchesTotpBucket(byte[] key, long bucket, String clean) {
        String candidate = computeTotp(key, bucket);
        return MessageDigest.isEqual(
                clean.getBytes(StandardCharsets.US_ASCII),
                candidate.getBytes(StandardCharsets.US_ASCII)
        );
    }

    public String generateQrDataUrl(String otpauthUri) {
        try {
            QRCodeWriter writer = new QRCodeWriter();
            BitMatrix matrix = writer.encode(otpauthUri, BarcodeFormat.QR_CODE, 220, 220);
            ByteArrayOutputStream baos = new ByteArrayOutputStream();
            MatrixToImageWriter.writeToStream(matrix, "PNG", baos);
            return "data:image/png;base64," + Base64.getEncoder().encodeToString(baos.toByteArray());
        } catch (Exception e) {
            throw new IllegalStateException("QR code generation failed", e);
        }
    }

    private String computeTotp(byte[] secret, long counter) {
        try {
            byte[] counterBytes = ByteBuffer.allocate(8).putLong(counter).array();
            Mac mac = Mac.getInstance("HmacSHA1");
            mac.init(new SecretKeySpec(secret, "HmacSHA1"));
            byte[] hmac = mac.doFinal(counterBytes);
            int offset = hmac[hmac.length - 1] & 0x0F;
            int binary = ((hmac[offset] & 0x7F) << 24)
                    | ((hmac[offset + 1] & 0xFF) << 16)
                    | ((hmac[offset + 2] & 0xFF) << 8)
                    | (hmac[offset + 3] & 0xFF);
            int otp = binary % 1_000_000;
            return String.format("%06d", otp);
        } catch (Exception e) {
            return "";
        }
    }

    private static String encodeBase32(byte[] data) {
        StringBuilder out = new StringBuilder();
        int buffer = 0;
        int bitsLeft = 0;
        for (byte b : data) {
            buffer = (buffer << 8) | (b & 0xFF);
            bitsLeft += 8;
            while (bitsLeft >= 5) {
                int index = (buffer >> (bitsLeft - 5)) & 0x1F;
                bitsLeft -= 5;
                out.append(BASE32_CHARS.charAt(index));
            }
        }
        if (bitsLeft > 0) {
            int index = (buffer << (5 - bitsLeft)) & 0x1F;
            out.append(BASE32_CHARS.charAt(index));
        }
        return out.toString();
    }

    private static byte[] decodeBase32(String base32) {
        String clean = base32.toUpperCase().replaceAll("[^A-Z2-7]", "");
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        int buffer = 0;
        int bitsLeft = 0;
        for (int i = 0; i < clean.length(); i++) {
            int val = BASE32_CHARS.indexOf(clean.charAt(i));
            if (val < 0) return null;
            buffer = (buffer << 5) | val;
            bitsLeft += 5;
            if (bitsLeft >= 8) {
                out.write((buffer >> (bitsLeft - 8)) & 0xFF);
                bitsLeft -= 8;
            }
        }
        return out.toByteArray();
    }

    private static String textOrNull(JsonNode node, String field) {
        JsonNode child = node.get(field);
        return (child != null && child.isTextual()) ? child.asText() : null;
    }

    private static String toHex(byte[] bytes) {
        StringBuilder sb = new StringBuilder(bytes.length * 2);
        for (byte b : bytes) {
            sb.append(Character.forDigit((b >> 4) & 0xF, 16));
            sb.append(Character.forDigit(b & 0xF, 16));
        }
        return sb.toString();
    }

    private static byte[] fromHex(String hex) {
        if (hex == null || hex.length() % 2 != 0) return null;
        byte[] out = new byte[hex.length() / 2];
        for (int i = 0; i < out.length; i++) {
            int hi = Character.digit(hex.charAt(i * 2), 16);
            int lo = Character.digit(hex.charAt(i * 2 + 1), 16);
            if (hi < 0 || lo < 0) return null;
            out[i] = (byte) ((hi << 4) | lo);
        }
        return out;
    }
}
