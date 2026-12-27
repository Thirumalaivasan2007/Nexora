package ai.nexora.backend.service;

import ai.nexora.backend.config.EnvBootstrap;
import ai.nexora.backend.web.GlobalExceptionHandler.ApiException;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.mail.internet.MimeMessage;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.MimeMessageHelper;
import org.springframework.stereotype.Service;
import org.springframework.web.util.HtmlUtils;

@Service
public class EmailService {
    private final JavaMailSender mailSender;
    private final ObjectMapper objectMapper;
    private final HttpClient httpClient = HttpClient.newBuilder()
            .connectTimeout(Duration.ofSeconds(8))
            .followRedirects(HttpClient.Redirect.NORMAL)
            .build();

    public EmailService(@Autowired(required = false) JavaMailSender mailSender, ObjectMapper objectMapper) {
        this.mailSender = mailSender;
        this.objectMapper = objectMapper;
    }

    public boolean isHttpsEmailConfigured() {
        return !EnvBootstrap.get("RESEND_API_KEY").isBlank()
                || !EnvBootstrap.get("BREVO_API_KEY").isBlank()
                || !EnvBootstrap.get("EMAIL_WEBHOOK_URL").isBlank();
    }

    public boolean isSmtpConfigured() {
        if (isHttpsEmailConfigured()) return true;
        return mailSender != null
                && !EnvBootstrap.get("SMTP_HOST").isBlank()
                && !EnvBootstrap.get("SMTP_USER").isBlank()
                && !EnvBootstrap.get("SMTP_PASS").isBlank();
    }

    private String getFromAddress() {
        String from = EnvBootstrap.get("SMTP_FROM");
        if (!from.isBlank()) return from;
        String user = EnvBootstrap.get("SMTP_USER");
        return !user.isBlank() ? user : "no-reply@nexora.example";
    }

    public record OtpDelivery(String deliveredVia, String previewCode) {}

    public OtpDelivery sendOtpEmail(String toEmail, String code, String contextLabel) {
        String subject = "Your NEXORA " + contextLabel + " code: " + code;
        String text = "Your one-time NEXORA " + contextLabel
                + " verification code is " + code + ". It expires in 10 minutes.";
        String html = "<div style=\"font-family:sans-serif;max-width:460px;margin:0 auto\">"
                + "<h2 style=\"color:#111\">NEXORA Verification Code</h2>"
                + "<p>Your one-time <strong>" + HtmlUtils.htmlEscape(contextLabel) + "</strong> code is:</p>"
                + "<p style=\"font-size:28px;font-weight:700;letter-spacing:6px;margin:20px 0\">"
                + HtmlUtils.htmlEscape(code) + "</p>"
                + "<p style=\"color:#666;font-size:12px\">This code expires in 10 minutes.</p>"
                + "</div>";

        if (isHttpsEmailConfigured()) {
            sendViaHttpsProvider(toEmail, subject, text, html);
            return new OtpDelivery("https", null);
        }

        if (mailSender != null
                && !EnvBootstrap.get("SMTP_HOST").isBlank()
                && !EnvBootstrap.get("SMTP_USER").isBlank()
                && !EnvBootstrap.get("SMTP_PASS").isBlank()) {
            try {
                SimpleMailMessage message = new SimpleMailMessage();
                message.setFrom(getFromAddress());
                message.setTo(toEmail);
                message.setSubject(subject);
                message.setText(text);
                mailSender.send(message);
                return new OtpDelivery("smtp", null);
            } catch (Exception e) {
                throw new ApiException(
                        HttpStatus.SERVICE_UNAVAILABLE,
                        "Email delivery failed (" + sanitizeMailError(e) + "). "
                                + "Cloud hosts like Render Free Tier block SMTP port 465/587 — set BREVO_API_KEY, "
                                + "RESEND_API_KEY, or EMAIL_WEBHOOK_URL (HTTPS), or sign in with Google."
                );
            }
        }
        return new OtpDelivery("local_preview", code);
    }

    public String sendInviteEmail(String toEmail, String inviteeName, String fromAdmin, String role, String acceptUrl) {
        String safeName = HtmlUtils.htmlEscape(inviteeName == null || inviteeName.isBlank() ? toEmail : inviteeName);
        String safeAdmin = HtmlUtils.htmlEscape(fromAdmin);
        String safeRole = HtmlUtils.htmlEscape(role);
        String safeUrl = HtmlUtils.htmlEscape(acceptUrl);
        String subject = fromAdmin + " invited you to join NEXORA";

        String textBody = "Hi " + (inviteeName == null || inviteeName.isBlank() ? toEmail : inviteeName) + ",\n\n"
                + fromAdmin + " has invited you to join NEXORA as " + role + ".\n\n"
                + "Confirm and accept your invite here:\n" + acceptUrl + "\n\n"
                + "Your account remains Pending until you confirm OK. Link expires in 7 days.";

        String htmlBody = "<div style=\"font-family:sans-serif;max-width:500px;margin:0 auto\">"
                + "<h2 style=\"color:#111\">Workspace Invitation — NEXORA</h2>"
                + "<p>Hi " + safeName + ",</p>"
                + "<p><strong>" + safeAdmin + "</strong> has invited you to join NEXORA Enterprise Intelligence Platform as <strong>" + safeRole + "</strong>.</p>"
                + "<p>Your account will remain <strong>Pending</strong> until you confirm OK.</p>"
                + "<p style=\"margin:24px 0\"><a href=\"" + safeUrl + "\" style=\"display:inline-block;padding:12px 24px;background:#2563eb;color:#fff;border-radius:6px;text-decoration:none;font-weight:600\">Review &amp; Confirm Invite</a></p>"
                + "<p style=\"color:#666;font-size:12px\">Link expires in 7 days.</p>"
                + "</div>";

        if (isHttpsEmailConfigured()) {
            sendViaHttpsProvider(toEmail, subject, textBody, htmlBody);
            return "https";
        }

        if (mailSender == null
                || EnvBootstrap.get("SMTP_HOST").isBlank()
                || EnvBootstrap.get("SMTP_USER").isBlank()
                || EnvBootstrap.get("SMTP_PASS").isBlank()) {
            return "local_preview";
        }

        try {
            MimeMessage mime = mailSender.createMimeMessage();
            MimeMessageHelper helper = new MimeMessageHelper(mime, true, "UTF-8");
            helper.setFrom(getFromAddress());
            helper.setTo(toEmail);
            helper.setSubject(subject);
            helper.setText(textBody, htmlBody);
            mailSender.send(mime);
            return "smtp";
        } catch (Exception e) {
            throw new ApiException(
                    HttpStatus.SERVICE_UNAVAILABLE,
                    "Invite email delivery failed (" + sanitizeMailError(e) + "). "
                            + "Configure BREVO_API_KEY, RESEND_API_KEY, or EMAIL_WEBHOOK_URL (HTTPS) for cloud email delivery."
            );
        }
    }

    private void sendViaHttpsProvider(String toEmail, String subject, String text, String html) {
        String resendKey = EnvBootstrap.get("RESEND_API_KEY");
        if (!resendKey.isBlank()) {
            sendResend(resendKey, toEmail, subject, text, html);
            return;
        }
        String brevoKey = EnvBootstrap.get("BREVO_API_KEY");
        if (!brevoKey.isBlank()) {
            sendBrevo(brevoKey, toEmail, subject, text, html);
            return;
        }
        String webhookUrl = EnvBootstrap.get("EMAIL_WEBHOOK_URL");
        if (!webhookUrl.isBlank()) {
            sendWebhook(webhookUrl, toEmail, subject, text, html);
        }
    }

    private void sendResend(String apiKey, String toEmail, String subject, String text, String html) {
        try {
            Map<String, Object> body = new LinkedHashMap<>();
            body.put("from", getFromAddress());
            body.put("to", List.of(toEmail));
            body.put("subject", subject);
            body.put("text", text);
            body.put("html", html);
            postJson("https://api.resend.com/emails", Map.of("Authorization", "Bearer " + apiKey), body, "Resend");
        } catch (ApiException e) {
            throw e;
        } catch (Exception e) {
            throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE, "Resend email delivery failed: " + e.getMessage());
        }
    }

    private void sendBrevo(String apiKey, String toEmail, String subject, String text, String html) {
        try {
            String fromRaw = getFromAddress();
            String senderEmail = extractEmail(fromRaw);
            Map<String, Object> body = new LinkedHashMap<>();
            body.put("sender", Map.of("name", "NEXORA", "email", senderEmail));
            body.put("to", List.of(Map.of("email", toEmail)));
            body.put("subject", subject);
            body.put("textContent", text);
            body.put("htmlContent", html);
            postJson("https://api.brevo.com/v3/smtp/email", Map.of("api-key", apiKey), body, "Brevo");
        } catch (ApiException e) {
            throw e;
        } catch (Exception e) {
            throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE, "Brevo email delivery failed: " + e.getMessage());
        }
    }

    private void sendWebhook(String webhookUrl, String toEmail, String subject, String text, String html) {
        try {
            Map<String, Object> body = new LinkedHashMap<>();
            body.put("to", toEmail);
            body.put("subject", subject);
            body.put("text", text);
            body.put("html", html);
            String secret = EnvBootstrap.get("EMAIL_WEBHOOK_SECRET");
            if (!secret.isBlank()) {
                body.put("secret", secret);
            }
            postJson(webhookUrl, Map.of(), body, "Email Webhook");
        } catch (ApiException e) {
            throw e;
        } catch (Exception e) {
            throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE, "Email webhook failed: " + e.getMessage());
        }
    }

    private void postJson(
            String url,
            Map<String, String> extraHeaders,
            Map<String, Object> payload,
            String providerName) throws Exception {
        HttpRequest.Builder builder = HttpRequest.newBuilder()
                .uri(URI.create(url))
                .timeout(Duration.ofSeconds(12))
                .header("Content-Type", "application/json")
                .header("Accept", "application/json");
        extraHeaders.forEach(builder::header);
        HttpRequest req = builder
                .POST(HttpRequest.BodyPublishers.ofString(
                        objectMapper.writeValueAsString(payload),
                        StandardCharsets.UTF_8))
                .build();
        HttpResponse<String> res = httpClient.send(req, HttpResponse.BodyHandlers.ofString());
        if (res.statusCode() < 200 || res.statusCode() >= 300) {
            String snippet = res.body() == null ? "" : res.body().replaceAll("\\s+", " ");
            if (snippet.length() > 160) snippet = snippet.substring(0, 160);
            throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE,
                    providerName + " rejected email (HTTP " + res.statusCode() + "): " + snippet);
        }
    }

    private static String extractEmail(String raw) {
        int lt = raw.indexOf('<');
        int gt = raw.indexOf('>');
        if (lt >= 0 && gt > lt) {
            return raw.substring(lt + 1, gt).trim();
        }
        return raw.trim();
    }

    private static String sanitizeMailError(Exception e) {
        String msg = e.getMessage() == null ? "connection timed out" : e.getMessage();
        return msg.length() > 90 ? msg.substring(0, 90) : msg;
    }
}
