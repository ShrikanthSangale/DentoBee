package com.dentobee;

import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.mail.MailException;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ResponseStatusException;

@Component
class InvitationEmail {
    private final JavaMailSender sender;
    private final String from;
    private final String publicUrl;

    InvitationEmail(ObjectProvider<JavaMailSender> sender,
        @Value("${DENTOBEE_MAIL_FROM:}") String from, @Value("${DENTOBEE_PUBLIC_URL:}") String publicUrl) {
        this.sender = sender.getIfAvailable();
        this.from = from;
        this.publicUrl = publicUrl.replaceAll("/+$","");
    }

    boolean available() {
        return sender != null && !from.isBlank() && !publicUrl.isBlank();
    }

    void send(String recipient, String clinic, String token) {
        if (!available()) throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE,"Invitation email delivery is unavailable.");
        deliver(recipient,"Join your clinic on DentoBee",
            "You have been invited to join " + clinic + " on DentoBee. Open this link within two days:\n\n" + publicUrl + "/invite?token=" + token,
            "Email delivery failed. You can still share the invitation link.");
    }

    void sendPasswordReset(String recipient,String token) {
        deliver(recipient,"Reset your DentoBee password",
            "Open this link within 30 minutes to set a new password:\n\n" + publicUrl + "/reset-password#token=" + token
            + "\n\nIf you did not request a reset, you can ignore this email.",
            "Password reset email delivery failed.");
    }

    private void deliver(String recipient,String subject,String body,String errorMessage) {
        var message = new SimpleMailMessage();
        message.setFrom(from);
        message.setTo(recipient);
        message.setSubject(subject);
        message.setText(body);
        try {
            sender.send(message);
        } catch (MailException error) {
            throw new ResponseStatusException(HttpStatus.BAD_GATEWAY,errorMessage);
        }
    }
}
