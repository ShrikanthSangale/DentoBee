package com.dentobee;

import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ArrayBlockingQueue;
import java.util.concurrent.RejectedExecutionException;
import java.util.concurrent.ThreadPoolExecutor;
import java.util.concurrent.TimeUnit;
import jakarta.annotation.PreDestroy;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;
import static com.dentobee.AccountController.*;
import static com.dentobee.ClinicAccess.*;

@RestController
@RequestMapping("/api/v1/auth/password")
class PasswordRecovery {
    private static final org.slf4j.Logger LOG = org.slf4j.LoggerFactory.getLogger(PasswordRecovery.class);
    private final JdbcTemplate db;
    private final InvitationEmail mail;
    private final ThreadPoolExecutor delivery = new ThreadPoolExecutor(1,2,30,TimeUnit.SECONDS,new ArrayBlockingQueue<>(32));

    PasswordRecovery(JdbcTemplate db, InvitationEmail mail) {
        this.db=db;
        this.mail=mail;
    }

    boolean available() { return mail.available(); }

    @PostMapping("/forgot")
    Map<String,String> forgot(@RequestBody Map<String,Object> body) {
        String recipient=email(body);
        if (!available()) throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE,"Password reset email is unavailable. Contact your clinic administrator.");
        try {
            delivery.execute(() -> issueReset(recipient));
        } catch (RejectedExecutionException e) {
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE,"Password reset is busy. Please try again shortly.");
        }
        return Map.of("message","If an active account uses that email, we’ll send it a password reset link.");
    }

    private void issueReset(String recipient) {
        try {
            String key=token();
            int changed=db.update("""
                insert into password_resets(user_id,token_hash,expires_at)
                select id,?,now()+interval '30 minutes' from users where lower(email)=? and active
                on conflict (user_id) do update set token_hash=excluded.token_hash,created_at=now(),expires_at=excluded.expires_at
                where password_resets.created_at < now()-interval '1 minute'
                """,digest(key),recipient);
            if (changed>0) {
                try { mail.sendPasswordReset(recipient,key); }
                catch (ResponseStatusException error) {
                    db.update("delete from password_resets where token_hash=?",digest(key));
                    LOG.warn("Password reset email delivery failed.");
                }
            }
        } catch (RuntimeException error) {
            LOG.warn("Unable to issue a password reset link.");
        }
    }

    @PostMapping("/reset")
    @Transactional
    void reset(@RequestBody Map<String,Object> body, HttpServletRequest request) {
        String key=required(body,"token");
        String password=password(body);
        var owners=db.query("""
            delete from password_resets r using users u
            where r.user_id=u.id and u.active and r.token_hash=? and r.expires_at>now()
            returning r.user_id
            """,(rs,row)->rs.getObject(1,UUID.class),digest(key));
        if (owners.isEmpty()) throw bad("This reset link is invalid or has expired. Request a new link.");
        db.update("update users set password_hash=?,session_version=session_version+1 where id=?",
            hashPassword(password),owners.getFirst());
        db.update("""
            insert into audit_events(actor_user_id,action,entity_type,entity_id)
            values (?,'account.password_reset','user',?)
            """,owners.getFirst(),owners.getFirst());
        var session=request.getSession(false);
        if (session != null && owners.getFirst().equals(session.getAttribute("user"))) session.invalidate();
    }

    @PreDestroy
    void stop() { delivery.shutdownNow(); }
}
