package com.dentobee;

import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.servlet.http.HttpServletRequest;
import java.time.ZoneId;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import static com.dentobee.ClinicAccess.*;

@RestController
@RequestMapping("/api/v1")
class ClinicController {
    private final JdbcTemplate db;
    private final ClinicAccess access;
    private final ObjectMapper json;
    private final InvitationEmail invitationEmail;

    ClinicController(JdbcTemplate db, ClinicAccess access, ObjectMapper json, InvitationEmail invitationEmail) {
        this.db = db;
        this.access = access;
        this.json = json;
        this.invitationEmail = invitationEmail;
    }

    @GetMapping("/clinic")
    Map<String, Object> clinic(HttpServletRequest request) {
        Scope s = access.current(request);
        return db.queryForMap("select name,timezone,settings::text as settings from clinics where tenant_id=? and id=?",
            s.tenant(), s.clinic());
    }

    @PutMapping("/clinic")
    @Transactional
    void update(@RequestBody Map<String,Object> body, HttpServletRequest request) {
        Scope s = access.current(request);
        s.require("owner");
        String timezone = required(body, "timezone");
        try { ZoneId.of(timezone); } catch (java.time.DateTimeException e) { throw bad("Choose a valid timezone."); }
        required(body, "phone");
        AccountController.email(body);
        validateHours(body);
        if (!value(body, "currency").isEmpty()) {
            try { java.util.Currency.getInstance(value(body, "currency")); }
            catch (IllegalArgumentException e) { throw bad("Use a valid uppercase currency code."); }
        }
        db.update("""
            update clinics set name=?,timezone=?,settings=settings || (?::jsonb - 'weeklyHours' - 'holidays')
            where tenant_id=? and id=?
            """,
            required(body, "name"), timezone, json.valueToTree(body).toString(), s.tenant(), s.clinic());
        access.audit(s, "clinic.updated", "clinic", s.clinic());
    }

    @PutMapping("/clinic/hours")
    @Transactional
    void updateBranchHours(@RequestBody Map<String,Object> body, HttpServletRequest request) {
        Scope s = access.current(request);
        s.require("owner");
        if (!(body.get("weeklyHours") instanceof Map<?,?> week) || week.size() != 7
            || !(body.get("holidays") instanceof List<?> holidays) || holidays.size() > 366) {
            throw bad("Provide a weekly schedule and up to 366 holiday dates.");
        }
        var normalizedWeek = new java.util.LinkedHashMap<String,Map<String,String>>();
        for (var day : java.time.DayOfWeek.values()) {
            Object raw = week.get(day.name());
            if (raw == null && week.containsKey(day.name())) {
                normalizedWeek.put(day.name(),null);
                continue;
            }
            if (!(raw instanceof Map<?,?> hours) || !(hours.get("open") instanceof String open)
                || !(hours.get("close") instanceof String close)) throw bad("Choose opening and closing times for " + day + ".");
            try {
                var opening = java.time.LocalTime.parse(open);
                var closing = java.time.LocalTime.parse(close);
                if (!opening.isBefore(closing)) throw bad("Closing time must be after opening time for " + day + ".");
                normalizedWeek.put(day.name(), Map.of("open",opening.toString(),"close",closing.toString()));
            } catch (java.time.DateTimeException ex) {
                throw bad("Choose valid opening and closing times for " + day + ".");
            }
        }
        var normalizedHolidays = new java.util.TreeSet<String>();
        for (Object holiday : holidays) {
            if (!(holiday instanceof String date) || !date.matches("\\d{4}-\\d{2}-\\d{2}")) throw bad("Choose a valid holiday date.");
            try { normalizedHolidays.add(java.time.LocalDate.parse(date).toString()); }
            catch (java.time.DateTimeException ex) { throw bad("Choose a valid holiday date."); }
        }
        db.update("""
            update clinics set settings=settings || ?::jsonb where tenant_id=? and id=?
            """,json.valueToTree(Map.of("weeklyHours",normalizedWeek,"holidays",normalizedHolidays)).toString(),s.tenant(),s.clinic());
        access.audit(s,"clinic.hours_updated","clinic",s.clinic());
    }

    @PostMapping("/clinic/locations")
    @Transactional
    Map<String,UUID> addLocation(@RequestBody Map<String,Object> body, HttpServletRequest request) {
        Scope s = access.current(request);
        s.require("owner");
        String timezone = required(body,"timezone");
        try { ZoneId.of(timezone); } catch (java.time.DateTimeException e) { throw bad("Choose a valid timezone."); }
        UUID clinic = db.queryForObject("insert into clinics(tenant_id,name,timezone) values (?,?,?) returning id",
            UUID.class, s.tenant(), required(body,"name"), timezone);
        db.update("insert into clinic_memberships values (?,?,?)",s.tenant(),clinic,s.user());
        db.update("""
            insert into team_profiles(tenant_id,clinic_id,user_id,name)
            select tenant_id,?,user_id,name from team_profiles where tenant_id=? and clinic_id=? and user_id=?
            """,clinic,s.tenant(),s.clinic(),s.user());
        access.audit(new Scope(s.user(),s.tenant(),clinic,s.role()),"clinic.created","clinic",clinic);
        return Map.of("id",clinic);
    }

    @GetMapping("/team")
    List<Map<String, Object>> team(HttpServletRequest request) {
        Scope s = access.current(request);
        return db.queryForList("""
            select p.user_id as id,p.name,p.active,t.role_code as role,
                case when ? then u.email end as email,
                case when ? then (p.details - 'profileImage')::text else '{}' end as details
            from team_profiles p join users u on u.id=p.user_id join tenant_memberships t using (tenant_id,user_id)
            where p.tenant_id=? and p.clinic_id=? and (? or p.active) order by p.name
            """, s.role().equals("owner"), s.role().equals("owner"), s.tenant(), s.clinic(), s.role().equals("owner"));
    }

    @PostMapping("/team/invitations")
    @Transactional
    Map<String, Object> invite(@RequestBody Map<String,Object> body, HttpServletRequest request) {
        Scope s = access.current(request);
        s.require("owner");
        String email = AccountController.email(body);
        String name = required(body, "name");
        String role = staffRole(body);
        db.queryForObject("select id from clinics where tenant_id=? and id=? for update", UUID.class, s.tenant(), s.clinic());
        if (Boolean.TRUE.equals(db.queryForObject("""
            select exists(select 1 from clinic_memberships m join users u on m.user_id=u.id
            where m.tenant_id=? and m.clinic_id=? and lower(u.email)=?)
            """,Boolean.class,s.tenant(),s.clinic(),email))) {
            throw bad("This person already belongs to the clinic. Edit their role in the team directory.");
        }
        db.update("delete from invitations where tenant_id=? and clinic_id=? and email=?",s.tenant(),s.clinic(),email);
        String token = AccountController.token();
        db.update("""
            insert into invitations(token_hash,tenant_id,clinic_id,email,name,role_code) values (?,?,?,?,?,?)
            """, AccountController.digest(token), s.tenant(), s.clinic(), email, name, role);
        access.audit(s, "team.invited", "clinic", s.clinic());
        return Map.of("path", "/invite?token=" + token, "emailEnabled", invitationEmail.available());
    }

    @GetMapping("/team/invitations")
    List<Map<String,Object>> pendingInvitations(HttpServletRequest request) {
        Scope s = access.current(request);
        s.require("owner");
        return db.queryForList("""
            select name,email,role_code as role,expires_at from invitations
            where tenant_id=? and clinic_id=? and expires_at>now()
            order by expires_at desc,email
            """,s.tenant(),s.clinic());
    }

    @PostMapping("/team/invitations/email")
    @Transactional
    void emailInvitation(@RequestBody Map<String,Object> body, HttpServletRequest request) {
        Scope s = access.current(request);
        s.require("owner");
        String token = required(body,"token");
        var invitations = db.queryForList("""
            select i.email,c.name from invitations i join clinics c on i.tenant_id=c.tenant_id and i.clinic_id=c.id
            where i.token_hash=? and i.tenant_id=? and i.clinic_id=? and i.expires_at>now()
            """,AccountController.digest(token),s.tenant(),s.clinic());
        if (invitations.isEmpty()) throw bad("This invitation is invalid or has expired.");
        var invite = invitations.getFirst();
        invitationEmail.send((String)invite.get("email"),(String)invite.get("name"),token);
        access.audit(s,"team.invite_emailed","clinic",s.clinic());
    }

    @PutMapping("/team/{id}")
    @Transactional
    void updateStaff(@PathVariable UUID id, @RequestBody Map<String,Object> body, HttpServletRequest request) {
        Scope s = access.current(request);
        s.require("owner");
        boolean owner = Boolean.TRUE.equals(db.queryForObject("""
            select exists(select 1 from tenant_memberships where tenant_id=? and user_id=? and role_code='owner')
            """,Boolean.class,s.tenant(),id));
        if (owner) throw bad("Owner access is managed separately.");
        validateHours(body);
        boolean active = !Boolean.FALSE.equals(body.get("active"));
        int count = db.update("""
            update team_profiles set name=?,active=?,details=details || (?::jsonb - 'profileImage')
            where tenant_id=? and clinic_id=? and user_id=?
            """, required(body, "name"), active, json.valueToTree(body).toString(), s.tenant(), s.clinic(), id);
        if (count == 0) throw bad("Team member not found.");
        db.update("update tenant_memberships set role_code=? where tenant_id=? and user_id=?", staffRole(body), s.tenant(), id);
        access.audit(s, "team.updated", "user", id);
    }

    private String staffRole(Map<String,Object> body) {
        String role = required(body, "role");
        if (!List.of("dentist","receptionist","assistant","auditor").contains(role)) throw bad("Choose a staff role.");
        return role;
    }

    private void validateHours(Map<String,Object> body) {
        String open = value(body, "open");
        String close = value(body, "close");
        try {
            if (!open.isEmpty() || !close.isEmpty()) {
                if (!java.time.LocalTime.parse(open).isBefore(java.time.LocalTime.parse(close))) {
                    throw bad("Closing time must follow opening time.");
                }
            }
            String days = value(body, "days");
            if (!days.isEmpty()) {
                for (String day : days.split(",")) {
                    java.time.DayOfWeek.valueOf(day.strip().toUpperCase(java.util.Locale.ROOT));
                }
            }
        } catch (java.time.DateTimeException | IllegalArgumentException e) {
            throw bad("Enter working hours and comma-separated weekday names such as Monday, Tuesday.");
        }
    }
}
