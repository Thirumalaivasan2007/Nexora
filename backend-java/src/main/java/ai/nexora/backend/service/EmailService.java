package ai.nexora.backend.service;

import ai.nexora.backend.config.EnvBootstrap;
import ai.nexora.backend.config.NexoraProperties;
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
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.MimeMessageHelper;
import org.springframework.stereotype.Service;
import org.springframework.web.util.HtmlUtils;

@Service
public class EmailService {
    private final JavaMailSender mailSender;
    private final ObjectMapper objectMapper;
    private final NexoraProperties properties;
    private final HttpClient httpClient = HttpClient.newBuilder()
            .connectTimeout(Duration.ofSeconds(8))
            .followRedirects(HttpClient.Redirect.NORMAL)
            .build();

    public EmailService(
            @Autowired(required = false) JavaMailSender mailSender,
            ObjectMapper objectMapper,
            @Autowired(required = false) NexoraProperties properties) {
        this.mailSender = mailSender;
        this.objectMapper = objectMapper;
        this.properties = properties;
    }

    private boolean isLocalDevPreviewAllowed() {
        String appUrl = properties != null ? properties.getAppUrl() : EnvBootstrap.get("NEXT_PUBLIC_APP_URL");
        return appUrl == null
                || appUrl.isBlank()
                || appUrl.startsWith("http://localhost")
                || appUrl.startsWith("http://127.0.0.1");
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
        String subject = "NEXORA Security Code · " + code + " (" + contextLabel + ")";
        String text = "NEXORA — Enterprise Intelligence & Execution Platform\n\n"
                + "Your one-time " + contextLabel + " verification code is: " + code + "\n\n"
                + "1. Enter this 6-digit code in the NEXORA verification screen.\n"
                + "2. Code expires automatically in 10 minutes.\n"
                + "3. Never share this code with anyone.";

        String html = buildOtpHtmlEmail(toEmail, code, contextLabel);

        if (isHttpsEmailConfigured()) {
            sendViaHttpsProvider(toEmail, subject, text, html);
            return new OtpDelivery("https", null);
        }

        if (mailSender != null
                && !EnvBootstrap.get("SMTP_HOST").isBlank()
                && !EnvBootstrap.get("SMTP_USER").isBlank()
                && !EnvBootstrap.get("SMTP_PASS").isBlank()) {
            try {
                MimeMessage mime = mailSender.createMimeMessage();
                MimeMessageHelper helper = new MimeMessageHelper(mime, true, "UTF-8");
                helper.setFrom(getFromAddress());
                helper.setTo(toEmail);
                helper.setSubject(subject);
                helper.setText(text, html);
                mailSender.send(mime);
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
        if (!isLocalDevPreviewAllowed()) {
            throw new ApiException(
                    HttpStatus.SERVICE_UNAVAILABLE,
                    "Email OTP delivery is not configured on this production host."
            );
        }
        return new OtpDelivery("local_preview", code);
    }

    public OtpDelivery sendPasswordResetEmail(String toEmail, String code, String resetUrl) {
        String subject = "NEXORA Password Reset · " + code;
        String text = "NEXORA — Enterprise Security\n\n"
                + "Use this single-use 6-digit code to reset your password: " + code + "\n\n"
                + "Or open this single-use secure reset link:\n" + resetUrl + "\n\n"
                + "Expires in 10 minutes. All prior sessions will be signed out upon reset.";

        String baseHtml = buildOtpHtmlEmail(toEmail, code, "password reset");
        String linkBlock = "<div style=\"margin-top:16px;text-align:center;\">"
                + "<a href=\"" + HtmlUtils.htmlEscape(resetUrl)
                + "\" style=\"display:inline-block;padding:10px 18px;background:#2563eb;color:#ffffff;"
                + "text-decoration:none;border-radius:8px;font-size:12px;font-weight:700;\">"
                + "Open Single-Use Reset Link</a></div>";
        String html = baseHtml.replace("<!-- Security Metadata Row -->", linkBlock + "\n<!-- Security Metadata Row -->");

        if (isHttpsEmailConfigured()) {
            sendViaHttpsProvider(toEmail, subject, text, html);
            return new OtpDelivery("https", null);
        }

        if (mailSender != null
                && !EnvBootstrap.get("SMTP_HOST").isBlank()
                && !EnvBootstrap.get("SMTP_USER").isBlank()
                && !EnvBootstrap.get("SMTP_PASS").isBlank()) {
            try {
                MimeMessage mime = mailSender.createMimeMessage();
                MimeMessageHelper helper = new MimeMessageHelper(mime, true, "UTF-8");
                helper.setFrom(getFromAddress());
                helper.setTo(toEmail);
                helper.setSubject(subject);
                helper.setText(text, html);
                mailSender.send(mime);
                return new OtpDelivery("smtp", null);
            } catch (Exception e) {
                throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE,
                        "Password reset email delivery failed (" + sanitizeMailError(e) + ").");
            }
        }
        if (!isLocalDevPreviewAllowed()) {
            throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE,
                    "Password reset email delivery is not configured on this production host.");
        }
        return new OtpDelivery("local_preview", code);
    }

    public String sendInviteEmail(String toEmail, String inviteeName, String fromAdmin, String role, String acceptUrl) {
        String safeInvitee = inviteeName == null || inviteeName.isBlank() ? toEmail : inviteeName;
        String subject = fromAdmin + " invited you to join NEXORA (" + role.toUpperCase() + ")";

        String textBody = "Hi " + safeInvitee + ",\n\n"
                + fromAdmin + " has invited you to join NEXORA Enterprise Platform as " + role + ".\n\n"
                + "Confirm and accept your invite here:\n" + acceptUrl + "\n\n"
                + "Your membership remains Pending until you click Confirm OK. Link expires in 7 days.";

        String htmlBody = buildInviteHtmlEmail(safeInvitee, fromAdmin, role, acceptUrl);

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

    private String buildOtpHtmlEmail(String toEmail, String code, String contextLabel) {
        String safeEmail = HtmlUtils.htmlEscape(toEmail);
        String safeContext = HtmlUtils.htmlEscape(contextLabel);
        String safeCode = HtmlUtils.htmlEscape(code);
        String cleanDigits = code.replaceAll("[^0-9]", "");
        while (cleanDigits.length() < 6) cleanDigits += "0";

        StringBuilder digitTiles = new StringBuilder();
        for (int i = 0; i < 6; i++) {
            String ch = HtmlUtils.htmlEscape(String.valueOf(cleanDigits.charAt(i)));
            String rightPad = i < 5 ? "padding-right:8px;" : "";
            digitTiles.append("<td style=\"").append(rightPad).append("\">")
                    .append("<div style=\"width:44px;height:54px;line-height:54px;text-align:center;")
                    .append("background-color:#ffffff;border:2px solid #2563eb;border-radius:10px;")
                    .append("font-family:'JetBrains Mono',Consolas,Monaco,monospace;font-size:26px;")
                    .append("font-weight:800;color:#0d0f12;box-shadow:0 3px 8px rgba(37,99,235,0.14);\">")
                    .append(ch)
                    .append("</div></td>");
        }

        return """
                <!DOCTYPE html>
                <html lang="en">
                <body style="margin:0;padding:0;background-color:#f1f3f5;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#111315;">
                  <table role="presentation" width="100%%" cellspacing="0" cellpadding="0" border="0" style="background-color:#f1f3f5;padding:32px 12px;">
                    <tr>
                      <td align="center">
                        <table role="presentation" width="100%%" cellspacing="0" cellpadding="0" border="0" style="max-width:540px;background-color:#ffffff;border-radius:14px;overflow:hidden;border:1px solid #dcdcd4;box-shadow:0 12px 32px rgba(17,19,21,0.08);">
                          <!-- Cobalt Top Bar -->
                          <tr>
                            <td style="height:4px;background-color:#2563eb;font-size:0;line-height:0;">&nbsp;</td>
                          </tr>
                          <!-- Dark Control-Room Header -->
                          <tr>
                            <td style="background-color:#0d0f12;padding:24px 28px;">
                              <table role="presentation" width="100%%" cellspacing="0" cellpadding="0" border="0">
                                <tr>
                                  <td valign="middle">
                                    <table role="presentation" cellspacing="0" cellpadding="0" border="0">
                                      <tr>
                                        <td style="width:32px;height:32px;background-color:#2563eb;border-radius:8px;text-align:center;vertical-align:middle;font-weight:800;font-size:17px;color:#ffffff;font-family:monospace;">N</td>
                                        <td style="padding-left:10px;">
                                          <div style="font-size:15px;font-weight:700;color:#f2f4f7;letter-spacing:0.6px;">NEXORA</div>
                                          <div style="font-size:11px;color:#939ca8;">Enterprise Intelligence Platform</div>
                                        </td>
                                      </tr>
                                    </table>
                                  </td>
                                  <td align="right" valign="middle">
                                    <span style="display:inline-block;padding:5px 10px;border-radius:999px;background-color:#172554;border:1px solid #2563eb;color:#93c5fd;font-size:10px;font-weight:700;letter-spacing:0.7px;text-transform:uppercase;">
                                      SECURITY OTP
                                    </span>
                                  </td>
                                </tr>
                              </table>
                            </td>
                          </tr>
                          <!-- Main Content -->
                          <tr>
                            <td style="padding:28px 28px 20px 28px;">
                              <h1 style="margin:0 0 8px 0;font-size:21px;font-weight:700;color:#111315;">Verify your %s</h1>
                              <p style="margin:0 0 22px 0;font-size:14px;line-height:1.6;color:#3f454d;">
                                Use the one-time verification code below for <strong style="color:#111315;">%s</strong>. This code activates your authenticated session safely.
                              </p>
                              <!-- Segmented 6-Box OTP Card -->
                              <table role="presentation" width="100%%" cellspacing="0" cellpadding="0" border="0" style="background-color:#f8fafc;border:1px dashed #93c5fd;border-radius:12px;">
                                <tr>
                                  <td align="center" style="padding:24px 16px 14px 16px;">
                                    <div style="font-size:11px;font-weight:700;letter-spacing:1.1px;text-transform:uppercase;color:#1d4ed8;margin-bottom:14px;">
                                      ONE-TIME 6-DIGIT VERIFICATION CODE
                                    </div>
                                    <table role="presentation" cellspacing="0" cellpadding="0" border="0">
                                      <tr>
                                        %s
                                      </tr>
                                    </table>
                                    <div style="margin-top:14px;font-size:12px;color:#585e67;">
                                      Copy code: <strong style="font-family:monospace;color:#111315;letter-spacing:2px;background:#e2e8f0;padding:2px 8px;border-radius:4px;">%s</strong>
                                    </div>
                                  </td>
                                </tr>
                              </table>
                              <!-- Security Metadata Row -->
                              <table role="presentation" width="100%%" cellspacing="0" cellpadding="0" border="0" style="margin-top:18px;background-color:#f7f7f5;border:1px solid #e9e9e2;border-radius:10px;">
                                <tr>
                                  <td width="50%%" style="padding:12px 14px;border-right:1px solid #e9e9e2;">
                                    <div style="font-size:10px;text-transform:uppercase;letter-spacing:0.6px;color:#585e67;font-weight:600;">Code Validity</div>
                                    <div style="font-size:13px;font-weight:700;color:#b45309;margin-top:2px;">10 Minutes (Single Use)</div>
                                  </td>
                                  <td width="50%%" style="padding:12px 14px;">
                                    <div style="font-size:10px;text-transform:uppercase;letter-spacing:0.6px;color:#585e67;font-weight:600;">Security Shield</div>
                                    <div style="font-size:13px;font-weight:700;color:#0f766e;margin-top:2px;">Zero-Bypass Verified</div>
                                  </td>
                                </tr>
                              </table>
                              <!-- 3-Step Flow Strip -->
                              <table role="presentation" width="100%%" cellspacing="0" cellpadding="0" border="0" style="margin-top:18px;">
                                <tr>
                                  <td style="font-size:12px;font-weight:700;color:#111315;padding-bottom:8px;">How verification completes:</td>
                                </tr>
                                <tr>
                                  <td style="font-size:12px;color:#3f454d;line-height:1.7;">
                                    <span style="display:inline-block;width:18px;height:18px;line-height:18px;text-align:center;border-radius:50%%;background:#dbeafe;color:#1d4ed8;font-weight:700;font-size:11px;margin-right:6px;">1</span>Paste or enter the 6 digits in NEXORA<br/>
                                    <span style="display:inline-block;width:18px;height:18px;line-height:18px;text-align:center;border-radius:50%%;background:#dbeafe;color:#1d4ed8;font-weight:700;font-size:11px;margin-right:6px;">2</span>Cryptographic session &amp; workspace tenant bind cleanly<br/>
                                    <span style="display:inline-block;width:18px;height:18px;line-height:18px;text-align:center;border-radius:50%%;background:#d1fae5;color:#0f766e;font-weight:700;font-size:11px;margin-right:6px;">3</span>Unlock all 13 Enterprise Intelligence divisions
                                  </td>
                                </tr>
                              </table>
                            </td>
                          </tr>
                          <!-- Security Footer -->
                          <tr>
                            <td style="background-color:#f7f7f5;padding:16px 28px;border-top:1px solid #e9e9e2;">
                              <p style="margin:0;font-size:11px;line-height:1.5;color:#585e67;">
                                Never share this verification code with anyone. If you did not request this email, you can safely ignore it — your account cannot be accessed without this code.
                              </p>
                            </td>
                          </tr>
                        </table>
                      </td>
                    </tr>
                  </table>
                </body>
                </html>
                """.formatted(safeContext, safeEmail, digitTiles.toString(), safeCode);
    }

    private String buildInviteHtmlEmail(String inviteeName, String fromAdmin, String role, String acceptUrl) {
        String safeName = HtmlUtils.htmlEscape(inviteeName);
        String safeAdmin = HtmlUtils.htmlEscape(fromAdmin);
        String safeRole = HtmlUtils.htmlEscape(role.toUpperCase());
        String safeUrl = HtmlUtils.htmlEscape(acceptUrl);

        return """
                <!DOCTYPE html>
                <html lang="en">
                <body style="margin:0;padding:0;background-color:#f1f3f5;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#111315;">
                  <table role="presentation" width="100%%" cellspacing="0" cellpadding="0" border="0" style="background-color:#f1f3f5;padding:32px 12px;">
                    <tr>
                      <td align="center">
                        <table role="presentation" width="100%%" cellspacing="0" cellpadding="0" border="0" style="max-width:540px;background-color:#ffffff;border-radius:14px;overflow:hidden;border:1px solid #dcdcd4;box-shadow:0 12px 32px rgba(17,19,21,0.08);">
                          <tr>
                            <td style="height:4px;background-color:#2563eb;font-size:0;line-height:0;">&nbsp;</td>
                          </tr>
                          <tr>
                            <td style="background-color:#0d0f12;padding:24px 28px;">
                              <table role="presentation" width="100%%" cellspacing="0" cellpadding="0" border="0">
                                <tr>
                                  <td>
                                    <table role="presentation" cellspacing="0" cellpadding="0" border="0">
                                      <tr>
                                        <td style="width:32px;height:32px;background-color:#2563eb;border-radius:8px;text-align:center;vertical-align:middle;font-weight:800;font-size:17px;color:#ffffff;font-family:monospace;">N</td>
                                        <td style="padding-left:10px;">
                                          <div style="font-size:15px;font-weight:700;color:#f2f4f7;letter-spacing:0.6px;">NEXORA</div>
                                          <div style="font-size:11px;color:#939ca8;">Team Workspace Invitation</div>
                                        </td>
                                      </tr>
                                    </table>
                                  </td>
                                  <td align="right">
                                    <span style="display:inline-block;padding:5px 10px;border-radius:999px;background-color:#1e293b;border:1px solid #38bdf8;color:#7dd3fc;font-size:10px;font-weight:700;letter-spacing:0.7px;">
                                      ROLE: %s
                                    </span>
                                  </td>
                                </tr>
                              </table>
                            </td>
                          </tr>
                          <tr>
                            <td style="padding:28px;">
                              <h1 style="margin:0 0 10px 0;font-size:21px;font-weight:700;color:#111315;">You are invited to collaborate</h1>
                              <p style="margin:0 0 18px 0;font-size:14px;line-height:1.6;color:#3f454d;">
                                Hi <strong>%s</strong>,<br/><br/>
                                <strong>%s</strong> invited you to join their isolated NEXORA enterprise workspace with <strong>%s</strong> permissions.
                              </p>
                              <table role="presentation" width="100%%" cellspacing="0" cellpadding="0" border="0" style="background-color:#fffbeb;border:1px solid #fcd34d;border-radius:10px;margin-bottom:22px;">
                                <tr>
                                  <td style="padding:12px 14px;font-size:12px;color:#92400e;">
                                    <strong>Status: Pending Approval</strong> — Your membership stays pending until you open the link below and confirm OK.
                                  </td>
                                </tr>
                              </table>
                              <table role="presentation" width="100%%" cellspacing="0" cellpadding="0" border="0">
                                <tr>
                                  <td align="center">
                                    <a href="%s" style="display:inline-block;padding:13px 28px;background-color:#2563eb;color:#ffffff;border-radius:8px;text-decoration:none;font-weight:700;font-size:14px;">
                                      Review &amp; Accept Workspace Invite
                                    </a>
                                  </td>
                                </tr>
                              </table>
                              <div style="margin-top:20px;padding:12px;background:#f7f7f5;border:1px solid #e9e9e2;border-radius:8px;font-size:11px;color:#585e67;word-break:break-all;">
                                Or open directly: <a href="%s" style="color:#1d4ed8;">%s</a>
                              </div>
                            </td>
                          </tr>
                          <tr>
                            <td style="background-color:#f7f7f5;padding:16px 28px;border-top:1px solid #e9e9e2;font-size:11px;color:#585e67;">
                              Invitation link expires in 7 days. Verified with Inviter OTP authorization.
                            </td>
                          </tr>
                        </table>
                      </td>
                    </tr>
                  </table>
                </body>
                </html>
                """.formatted(safeRole, safeName, safeAdmin, safeRole, safeUrl, safeUrl, safeUrl);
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
        if ("Email Webhook".equals(providerName) && res.body() != null && res.body().contains("accounts.google.com")) {
            throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE,
                    "Apps Script deployment access must be set to 'Anyone' (currently requires Google login).");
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
