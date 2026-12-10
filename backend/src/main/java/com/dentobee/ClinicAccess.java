package com.dentobee;

import jakarta.servlet.http.HttpServletRequest;
import java.util.Map;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ResponseStatusException;

@Component
class ClinicAccess {
    record Scope(UUID user, UUID tenant, UUID clinic, String role) {
        boolean clinical() {
            return role.equals("owner") || role.equals("dentist");
        }
        void require(String... roles) {
            if (!java.util.List.of(roles).contains(role)) {
                throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Your role cannot perform this action.");
            }
        }
    }

    private final JdbcTemplate db;

    ClinicAccess(JdbcTemplate db) {
        this.db = db;
    }

    Scope current(HttpServletRequest request) {
        var session = request.getSession(false);
        if (session == null || !(session.getAttribute("user") instanceof UUID user)) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Please sign in.");
        }
        UUID clinic = (UUID) session.getAttribute("clinic");
        Long version = (Long) session.getAttribute("sessionVersion");
        String expected = request.getHeader("X-DentoBee-Clinic");
        if (expected != null && !expected.equals(clinic.toString())) {
            throw new ResponseStatusException(HttpStatus.CONFLICT,"The active location changed. Reload the workspace.");
        }
        return db.query("""
            select m.tenant_id, t.role_code from clinic_memberships m
            join tenant_memberships t using (tenant_id, user_id)
            join team_profiles p using (tenant_id, clinic_id, user_id)
            join users u on u.id = m.user_id
            where m.user_id = ? and m.clinic_id = ? and p.active and u.active and u.session_version=?
            """, (rs, row) -> new Scope(user, rs.getObject(1, UUID.class), clinic, rs.getString(2)), user, clinic, version)
            .stream().findFirst().orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Access expired."));
    }

    void audit(Scope scope, String action, String type, UUID entity) {
        db.update("""
            insert into audit_events(tenant_id, clinic_id, actor_user_id, action, entity_type, entity_id)
            values (?, ?, ?, ?, ?, ?)
            """, scope.tenant(), scope.clinic(), scope.user(), action, type, entity);
    }

    static String value(Map<String, Object> body, String key) {
        var value = body.get(key);
        return value instanceof String text ? text.strip() : "";
    }

    static String required(Map<String, Object> body, String key) {
        String result = value(body, key);
        if (result.isBlank()) throw bad(key + " is required.");
        return result;
    }

    static ResponseStatusException bad(String message) {
        return new ResponseStatusException(HttpStatus.BAD_REQUEST, message);
    }
}
