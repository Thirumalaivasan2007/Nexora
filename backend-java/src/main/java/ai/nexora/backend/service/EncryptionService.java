package ai.nexora.backend.service;

import ai.nexora.backend.config.NexoraProperties;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.util.Base64;
import javax.crypto.Cipher;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;
import org.springframework.stereotype.Service;

/**
 * AES-256-GCM envelope encryption service for tenant workspace secrets.
 */
@Service
public class EncryptionService {
    private static final SecureRandom RANDOM = new SecureRandom();
    private final NexoraProperties properties;

    public record EncryptedPayload(String ciphertextBase64, String ivBase64, String hint) {}

    public EncryptionService(NexoraProperties properties) {
        this.properties = properties;
    }

    private SecretKeySpec deriveKey() throws Exception {
        String raw = properties.getAuthSecret();
        if (raw == null || raw.isBlank()) {
            raw = "nexora-default-workspace-secret-derivation-seed";
        }
        MessageDigest sha = MessageDigest.getInstance("SHA-256");
        byte[] keyBytes = sha.digest(raw.getBytes(StandardCharsets.UTF_8));
        return new SecretKeySpec(keyBytes, "AES");
    }

    public EncryptedPayload encrypt(String plaintext) {
        try {
            byte[] iv = new byte[12];
            RANDOM.nextBytes(iv);
            Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
            cipher.init(Cipher.ENCRYPT_MODE, deriveKey(), new GCMParameterSpec(128, iv));
            byte[] cipherBytes = cipher.doFinal(plaintext.getBytes(StandardCharsets.UTF_8));
            String hint = plaintext.length() <= 4
                    ? "****"
                    : "••••" + plaintext.substring(plaintext.length() - 4);
            return new EncryptedPayload(
                    Base64.getEncoder().encodeToString(cipherBytes),
                    Base64.getEncoder().encodeToString(iv),
                    hint
            );
        } catch (Exception e) {
            throw new IllegalStateException("Failed to encrypt secret payload", e);
        }
    }

    public String decrypt(String ciphertextBase64, String ivBase64) {
        try {
            byte[] iv = Base64.getDecoder().decode(ivBase64);
            byte[] cipherBytes = Base64.getDecoder().decode(ciphertextBase64);
            Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
            cipher.init(Cipher.DECRYPT_MODE, deriveKey(), new GCMParameterSpec(128, iv));
            byte[] plain = cipher.doFinal(cipherBytes);
            return new String(plain, StandardCharsets.UTF_8);
        } catch (Exception e) {
            throw new IllegalStateException("Failed to decrypt secret payload", e);
        }
    }
}
