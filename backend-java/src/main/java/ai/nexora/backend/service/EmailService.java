package ai.nexora.backend.service;

import ai.nexora.backend.config.EnvBootstrap;
import jakarta.mail.internet.MimeMessage;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.MimeMessageHelper;
import org.springframework.stereotype.Service;
import org.springframework.web.util.HtmlUtils;

@Service
public class EmailService {
    private final JavaMailSender mailSender;

    public EmailService(@Autowired(required = false) JavaMailSender mailSender) {
        this.mailSender = mailSender;
    }

    public boolean isSmtpConfigured() {
        return mailSender != null
                && !EnvBootstrap.get("SMTP_HOST").isBlank()
                && !EnvBootstrap.get("SMTP_USER").isBlank()
                && !EnvBootstrap.get("SMTP_PASS").isBlank();
    }

    private String getFromAddress() {
        String from = EnvBootstrap.get("SMTP_FROM");
        return from.isBlank() ? "no-reply@nexora.example" : from;
    }

    public record OtpDelivery(String deliveredVia, String previewCode) {}

    public OtpDelivery sendOtpEmail(String toEmail, String code, String contextLabel) {
        if (isSmtpConfigured()) {
            SimpleMailMessage message = new SimpleMailMessage();
            message.setFrom(getFromAddress());
            message.setTo(toEmail);
            message.setSubject("Your NEXORA " + contextLabel + " code: " + code);
            message.setText("Your one-time NEXORA " + contextLabel
                    + " verification code is " + code + ". It expires in 10 minutes.");
            mailSender.send(message);
            return new OtpDelivery("smtp", null);
        }
        return new OtpDelivery("local_preview", code);
    }

    public String sendInviteEmail(String toEmail, String inviteeName, String fromAdmin, String role, String acceptUrl) {
        if (!isSmtpConfigured()) {
            return "local_preview";
        }
        try {
            MimeMessage mime = mailSender.createMimeMessage();
            MimeMessageHelper helper = new MimeMessageHelper(mime, true, "UTF-8");
            helper.setFrom(getFromAddress());
            helper.setTo(toEmail);
            helper.setSubject(fromAdmin + " invited you to join NEXORA");

            String safeName = HtmlUtils.htmlEscape(inviteeName == null || inviteeName.isBlank() ? toEmail : inviteeName);
            String safeAdmin = HtmlUtils.htmlEscape(fromAdmin);
            String safeRole = HtmlUtils.htmlEscape(role);
            String safeUrl = HtmlUtils.htmlEscape(acceptUrl);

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

            helper.setText(textBody, htmlBody);
            mailSender.send(mime);
            return "smtp";
        } catch (Exception e) {
            throw new IllegalStateException("Failed to send invite email via SMTP: " + e.getMessage(), e);
        }
    }
}
