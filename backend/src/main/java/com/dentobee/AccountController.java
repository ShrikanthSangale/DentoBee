package com.dentobee;

import jakarta.servlet.http.HttpServletRequest;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.time.ZoneId;
import java.util.Base64;
import java.util.HexFormat;
import java.util.LinkedHashMap;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import javax.crypto.SecretKeyFactory;
import javax.crypto.spec.PBEKeySpec;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;
import static com.dentobee.ClinicAccess.*;

@RestController
@RequestMapping("/api/v1")
class AccountController {
    record GoogleIdentity(String subject, String email, String name, long expiresAt) implements java.io.Serializable {}
    private static final SecureRandom RANDOM = new SecureRandom();
    private final JdbcTemplate db;
    private final ClinicAccess access;
    private final ObjectMapper json;
    private final String dummyHash = hashPassword("invalid-account-placeholder");

    AccountController(JdbcTemplate db, ClinicAccess access, ObjectMapper json) {
        this.db = db;
        this.access = access;
        this.json = json;
    }

    @PostMapping("/register")
    @Transactional
    Map<String, Object> register(@RequestBody Map<String, Object> body, HttpServletRequest request) {
        return registerOwner(body, email(body), hashPassword(password(body)), null, request);
    }

    @GetMapping("/google/registration")
    Map<String,String> googleRegistration(HttpServletRequest request) {
        GoogleIdentity identity = pendingGoogleIdentity(request);
        return Map.of("email",identity.email(),"name",identity.name());
    }

    @PostMapping("/google/registration")
    @Transactional
    Map<String,Object> registerWithGoogle(@RequestBody Map<String,Object> body, HttpServletRequest request) {
        GoogleIdentity identity = pendingGoogleIdentity(request);
        return registerOwner(body,identity.email(),null,identity.subject(),request);
    }

    private Map<String,Object> registerOwner(Map<String,Object> body, String email, String hash, String googleSubject,
        HttpServletRequest request) {
        String name = required(body, "name");
        String clinicName = required(body, "clinic");
        String timezone = required(body, "timezone");
        try { ZoneId.of(timezone); } catch (java.time.DateTimeException e) { throw bad("Choose a valid timezone."); }
        UUID user = createUser(email,hash,googleSubject);
        UUID tenant = db.queryForObject("insert into tenants(name) values (?) returning id", UUID.class, clinicName);
        UUID clinic = db.queryForObject("insert into clinics(tenant_id,name,timezone) values (?,?,?) returning id",
            UUID.class, tenant, clinicName, timezone);
        addMembership(tenant, clinic, user, "owner", name);
        access.audit(new Scope(user, tenant, clinic, "owner"), "clinic.created", "clinic", clinic);
        signIn(request, user, clinic, 0);
        return session(request);
    }

    @PostMapping("/login")
    Map<String, Object> login(@RequestBody Map<String, Object> body, HttpServletRequest request) {
        String email = email(body);
        String password = body.get("password") instanceof String value ? value : "";
        if (password.length() > 128) throw bad("Password is too long.");
        var rows = db.queryForList("""
            select u.id, u.password_hash, u.session_version, m.clinic_id from users u
            join team_profiles m on m.user_id = u.id
            where lower(u.email) = ? and u.active and m.active order by m.clinic_id limit 1
            """, email);
        String hash = rows.isEmpty() ? dummyHash : (String) rows.getFirst().get("password_hash");
        if (!matches(password, hash == null ? dummyHash : hash) || hash == null || rows.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Email or password is incorrect.");
        }
        var row = rows.getFirst();
        signIn(request, (UUID) row.get("id"), (UUID) row.get("clinic_id"), (Long) row.get("session_version"));
        Scope scope = access.current(request);
        access.audit(scope, "account.login", "user", scope.user());
        return session(request);
    }

    @GetMapping("/session")
    Map<String, Object> session(HttpServletRequest request) {
        Scope scope = access.current(request);
        var account = db.queryForMap("""
            select c.id, c.name as clinic, organization.name as organization, c.timezone, p.name, u.email, t.role_code as role,
                coalesce(p.details->>'phone','') as phone
            from clinics c join tenants organization on organization.id=c.tenant_id
            join team_profiles p on c.tenant_id=p.tenant_id and c.id=p.clinic_id
            join users u on u.id=p.user_id join tenant_memberships t on t.tenant_id=c.tenant_id and t.user_id=u.id
            where c.tenant_id=? and c.id=? and u.id=?
            """, scope.tenant(), scope.clinic(), scope.user());
        account.put("clinics", db.queryForList("""
            select c.id,c.name,organization.name as organization from clinics c
            join tenants organization on organization.id=c.tenant_id
            join team_profiles p on p.tenant_id=c.tenant_id and p.clinic_id=c.id
            where p.user_id=? and p.active order by organization.name,c.name,c.id
            """, scope.user()));
        return account;
    }

    @GetMapping("/profile")
    Map<String,Object> profile(HttpServletRequest request) {
        Scope scope = access.current(request);
        return db.queryForMap("""
            select name, details->>'phone' as phone, details->>'profileImage' as "profileImage",
                details->>'education' as education, details->>'workExperience' as "workExperience",
                details->>'yearsExperience' as "yearsExperience", details->>'patientsTreated' as "patientsTreated",
                details->>'specialization' as specialization, details->>'bio' as bio
            from team_profiles where tenant_id=? and clinic_id=? and user_id=?
            """,scope.tenant(),scope.clinic(),scope.user());
    }

    @PutMapping("/profile")
    @Transactional
    void updateProfile(@RequestBody Map<String,Object> body, HttpServletRequest request) {
        Scope scope = access.current(request);
        String name = required(body, "name");
        String phone = value(body, "phone");
        if (name.length() > 120 || phone.length() > 40) throw bad("Name or phone number is too long.");
        var details = new LinkedHashMap<String,Object>();
        details.put("phone",phone);
        putProfileText(details,body,"education",1200);
        putProfileText(details,body,"workExperience",2000);
        putProfileText(details,body,"specialization",160);
        putProfileText(details,body,"bio",1200);
        putProfileCount(details,body,"yearsExperience",90);
        putProfileCount(details,body,"patientsTreated",10000000);
        if (body.containsKey("profileImage")) {
            String image = value(body,"profileImage");
            validateProfileImage(image);
            details.put("profileImage",image);
        }
        db.update("""
            update team_profiles set name=?, details=details || ?::jsonb
            where tenant_id=? and clinic_id=? and user_id=?
            """,name,json.valueToTree(details).toString(),scope.tenant(),scope.clinic(),scope.user());
        access.audit(scope,"account.profile_updated","user",scope.user());
    }

    private static void putProfileText(Map<String,Object> details, Map<String,Object> body, String key, int limit) {
        if (!body.containsKey(key)) return;
        String text = value(body,key);
        if (text.length() > limit) throw bad("Use up to " + limit + " characters in " + key + ".");
        details.put(key,text);
    }

    private static void putProfileCount(Map<String,Object> details, Map<String,Object> body, String key, int limit) {
        if (!body.containsKey(key)) return;
        String text = value(body,key);
        if (text.isEmpty()) {
            details.put(key,null);
            return;
        }
        try {
            int count = Integer.parseInt(text);
            if (count < 0 || count > limit) throw new NumberFormatException();
            details.put(key,count);
        } catch (NumberFormatException e) {
            String label = key.equals("yearsExperience") ? "Years of experience" : "Career patients treated";
            throw bad(label + " must be a whole number from 0 to " + limit + ".");
        }
    }

    private static void validateProfileImage(String image) {
        if (image.isEmpty()) return;
        int limit = 512 * 1024;
        if (image.length() > 4 * ((limit + 2) / 3) + 32) throw bad("Choose a profile image up to 512 KB.");
        int separator = image.indexOf(',');
        String type = separator < 0 ? "" : image.substring(0,separator);
        int signatureLength = type.equals("data:image/png;base64") ? 8 : type.equals("data:image/jpeg;base64") ? 3 : 0;
        try {
            if (signatureLength > 0) {
                byte[] bytes = Base64.getDecoder().decode(image.substring(separator + 1));
                if (bytes.length > limit) throw bad("Choose a profile image up to 512 KB.");
                if (bytes.length >= signatureLength) {
                    String signature = HexFormat.of().formatHex(bytes,0,signatureLength);
                    if (signature.equals("89504e470d0a1a0a") || signature.equals("ffd8ff")) return;
                }
            }
        } catch (IllegalArgumentException e) {
            throw bad("Choose a valid JPEG or PNG profile image.");
        }
        throw bad("Choose a valid JPEG or PNG profile image.");
    }

    @PostMapping("/session/clinic/{clinic}")
    Map<String,Object> selectClinic(@PathVariable UUID clinic, HttpServletRequest request) {
        Scope scope = access.current(request);
        if (!Boolean.TRUE.equals(db.queryForObject("""
            select exists(select 1 from team_profiles where user_id=? and clinic_id=? and active)
            """, Boolean.class, scope.user(), clinic))) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "You do not have access to this location.");
        }
        request.getSession(false).setAttribute("clinic", clinic);
        return session(request);
    }

    @PostMapping("/logout")
    void logout(HttpServletRequest request) {
        var session = request.getSession(false);
        if (session != null) session.invalidate();
    }

    @PostMapping("/invite/accept")
    @Transactional
    Map<String, Object> accept(@RequestBody Map<String, Object> body, HttpServletRequest request) {
        var invites = db.queryForList("""
            delete from invitations where token_hash=? and expires_at>now()
            returning tenant_id,clinic_id,email,name,role_code
            """, digest(required(body, "token")));
        if (invites.isEmpty()) throw bad("This invitation is invalid or has expired.");
        var invite = invites.getFirst();
        String email = (String) invite.get("email");
        String password = password(body);
        var existing = db.queryForList("select id,password_hash,active,session_version from users where lower(email)=?", email);
        UUID user;
        long sessionVersion = 0;
        if (existing.isEmpty()) {
            user = createUser(email,hashPassword(password),null);
        } else {
            var account = existing.getFirst();
            String hash = (String) account.get("password_hash");
            if (!Boolean.TRUE.equals(account.get("active")) || hash == null || !matches(password, hash)) {
                throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Use the existing password for this email.");
            }
            user = (UUID) account.get("id");
            sessionVersion = (Long) account.get("session_version");
        }
        UUID clinic = (UUID) invite.get("clinic_id");
        UUID tenant = (UUID) invite.get("tenant_id");
        String role = (String) invite.get("role_code");
        db.update("insert into tenant_memberships values (?,?,?) on conflict do nothing", tenant, user, role);
        int added = db.update("insert into clinic_memberships values (?,?,?) on conflict do nothing", tenant, clinic, user);
        if (added == 0) throw new ResponseStatusException(HttpStatus.CONFLICT, "This account already belongs to the clinic.");
        db.update("insert into team_profiles(tenant_id,clinic_id,user_id,name) values (?,?,?,?)", tenant, clinic, user, invite.get("name"));
        access.audit(new Scope(user, tenant, clinic, role), "team.joined", "user", user);
        signIn(request, user, clinic, sessionVersion);
        return session(request);
    }

    private UUID createUser(String email, String hash, String googleSubject) {
        return db.query("insert into users(email,password_hash,active,google_subject) values (?,?,true,?) on conflict do nothing returning id",
            (rs, row) -> rs.getObject(1, UUID.class), email, hash, googleSubject).stream().findFirst()
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.CONFLICT, "An account already uses this email."));
    }

    private void addMembership(UUID tenant, UUID clinic, UUID user, String role, String name) {
        db.update("insert into tenant_memberships values (?,?,?)", tenant, user, role);
        db.update("insert into clinic_memberships values (?,?,?)", tenant, clinic, user);
        db.update("insert into team_profiles(tenant_id,clinic_id,user_id,name) values (?,?,?,?)", tenant, clinic, user, name);
    }

    static void signIn(HttpServletRequest request, UUID user, UUID clinic, long version) {
        var previous = request.getSession(false);
        if (previous != null) previous.invalidate();
        var session = request.getSession(true);
        session.setAttribute("user", user);
        session.setAttribute("clinic", clinic);
        session.setAttribute("sessionVersion",version);
    }

    private static GoogleIdentity pendingGoogleIdentity(HttpServletRequest request) {
        var session = request.getSession(false);
        if (session != null && session.getAttribute("googleIdentity") instanceof GoogleIdentity identity
            && identity.expiresAt() > System.currentTimeMillis()) return identity;
        throw new ResponseStatusException(HttpStatus.UNAUTHORIZED,"Restart registration from Continue with Google.");
    }

    static String email(Map<String, Object> body) {
        String email = required(body, "email").toLowerCase(Locale.ROOT);
        if (email.length() > 254 || !email.matches("[^\\s@]+@[^\\s@]+\\.[^\\s@]+")) throw bad("Enter a valid email.");
        return email;
    }

    static String password(Map<String, Object> body) {
        String password = body.get("password") instanceof String value ? value : "";
        if (password.length() < 12 || password.length() > 128) throw bad("Use a password with 12–128 characters.");
        return password;
    }

    static String token() {
        byte[] bytes = new byte[32];
        RANDOM.nextBytes(bytes);
        return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    }

    static String digest(String token) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(token.getBytes(StandardCharsets.UTF_8)));
        } catch (java.security.GeneralSecurityException e) {
            throw new IllegalStateException(e);
        }
    }

    static String hashPassword(String password) {
        byte[] salt = new byte[16];
        RANDOM.nextBytes(salt);
        return HexFormat.of().formatHex(salt) + ":" + HexFormat.of().formatHex(derive(password, salt));
    }

    private static boolean matches(String password, String hash) {
        var parts = hash.split(":");
        var hex = HexFormat.of();
        return MessageDigest.isEqual(hex.parseHex(parts[1]), derive(password, hex.parseHex(parts[0])));
    }

    private static byte[] derive(String password, byte[] salt) {
        var key = new PBEKeySpec(password.toCharArray(), salt, 600_000, 256);
        try {
            return SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256").generateSecret(key).getEncoded();
        } catch (java.security.GeneralSecurityException e) {
            throw new IllegalStateException(e);
        } finally {
            key.clearPassword();
        }
    }
}
