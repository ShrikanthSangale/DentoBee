package com.dentobee;

import com.fasterxml.jackson.databind.JsonNode;
import jakarta.servlet.http.HttpServletRequest;
import java.net.URI;
import java.net.http.HttpClient;
import java.time.Duration;
import java.util.Base64;
import java.util.HexFormat;
import java.util.Map;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.oauth2.jwt.JwtValidators;
import org.springframework.security.oauth2.jwt.NimbusJwtDecoder;
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.client.RestClient;
import org.springframework.web.util.UriComponentsBuilder;
import static com.dentobee.AccountController.*;

@RestController
@RequestMapping("/api/v1/auth")
class GoogleAccountController {
    private record GoogleRequest(String state, String nonce, String verifier, String origin, long expiresAt)
        implements java.io.Serializable {}
    private final JdbcTemplate db;
    private final ClinicAccess access;
    private final PasswordRecovery recovery;
    private final String clientId;
    private final String clientSecret;
    private final String redirectUri;
    private final RestClient client;
    private final NimbusJwtDecoder decoder;

    GoogleAccountController(JdbcTemplate db, ClinicAccess access, PasswordRecovery recovery,
        @Value("${DENTOBEE_GOOGLE_CLIENT_ID:}") String clientId,
        @Value("${DENTOBEE_GOOGLE_CLIENT_SECRET:}") String clientSecret,
        @Value("${DENTOBEE_PUBLIC_URL:http://localhost:5173}") String publicUrl) {
        this.db=db;
        this.access=access;
        this.recovery=recovery;
        this.clientId=clientId;
        this.clientSecret=clientSecret;
        redirectUri=publicUrl.replaceAll("/+$","") + "/api/v1/auth/google/callback";
        var requests = new JdkClientHttpRequestFactory(HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5)).build());
        requests.setReadTimeout(Duration.ofSeconds(8));
        client=RestClient.builder().requestFactory(requests).build();
        decoder=NimbusJwtDecoder.withJwkSetUri("https://www.googleapis.com/oauth2/v3/certs")
            .restOperations(new org.springframework.web.client.RestTemplate(requests)).build();
        decoder.setJwtValidator(JwtValidators.createDefaultWithIssuer("https://accounts.google.com"));
    }

    @GetMapping("/options")
    Map<String,Boolean> options() {
        return Map.of("google",configured(),"passwordReset",recovery.available());
    }

    @GetMapping("/google")
    ResponseEntity<Void> start(@RequestParam(defaultValue="login") String mode, HttpServletRequest request) {
        String origin = "register".equals(mode) ? "/register" : "/login";
        if (!configured()) return redirect(origin + "?google=unavailable");
        var auth = new GoogleRequest(token(),token(),token(),origin,System.currentTimeMillis()+600000);
        var session = request.getSession();
        session.removeAttribute("googleIdentity");
        session.setAttribute("googleRequest",auth);
        var challenge = Base64.getUrlEncoder().withoutPadding().encodeToString(HexFormat.of().parseHex(digest(auth.verifier())));
        URI uri = UriComponentsBuilder.fromUriString("https://accounts.google.com/o/oauth2/v2/auth")
            .queryParam("client_id",clientId).queryParam("redirect_uri",redirectUri)
            .queryParam("response_type","code").queryParam("scope","openid email profile")
            .queryParam("prompt","select_account")
            .queryParam("state",auth.state()).queryParam("nonce",auth.nonce())
            .queryParam("code_challenge",challenge).queryParam("code_challenge_method","S256")
            .build().encode().toUri();
        return redirect(uri.toString());
    }

    @GetMapping("/google/callback")
    ResponseEntity<Void> complete(@RequestParam(defaultValue="") String state,
        @RequestParam(defaultValue="") String code, HttpServletRequest request) {
        var session = request.getSession(false);
        if (!configured() || session == null || !(session.getAttribute("googleRequest") instanceof GoogleRequest auth)
            || !auth.state().equals(state) || auth.expiresAt() <= System.currentTimeMillis()) {
            return redirect("/login?google=failed");
        }
        session.removeAttribute("googleRequest");
        if (code.isBlank()) return redirect(auth.origin()+"?google=failed");
        GoogleIdentity identity;
        try {
            var form = new LinkedMultiValueMap<String,String>();
            form.add("code",code);
            form.add("client_id",clientId);
            form.add("client_secret",clientSecret);
            form.add("redirect_uri",redirectUri);
            form.add("grant_type","authorization_code");
            form.add("code_verifier",auth.verifier());
            JsonNode tokens = client.post().uri("https://oauth2.googleapis.com/token")
                .contentType(MediaType.APPLICATION_FORM_URLENCODED).body(form).retrieve().body(JsonNode.class);
            if (tokens == null) return redirect(auth.origin()+"?google=failed");
            var jwt = decoder.decode(tokens.path("id_token").asText());
            String authorizedParty = jwt.getClaimAsString("azp");
            String subject = jwt.getSubject();
            String verifiedEmail = jwt.getClaimAsString("email");
            if (!jwt.getAudience().contains(clientId) || (jwt.getAudience().size() > 1 && authorizedParty == null)
                || (authorizedParty != null && !clientId.equals(authorizedParty))
                || !auth.nonce().equals(jwt.getClaimAsString("nonce"))
                || !Boolean.TRUE.equals(jwt.getClaimAsBoolean("email_verified"))
                || subject == null || subject.isBlank() || verifiedEmail == null) {
                return redirect(auth.origin()+"?google=failed");
            }
            String name = jwt.getClaimAsString("name");
            identity = new GoogleIdentity(subject,email(Map.of("email",verifiedEmail)),name == null ? "" : name,
                System.currentTimeMillis()+600000);
        } catch (org.springframework.web.client.RestClientException | org.springframework.security.oauth2.jwt.JwtException
            | org.springframework.web.server.ResponseStatusException error) {
            return redirect(auth.origin()+"?google=failed");
        }
        var users = db.queryForList("""
            select u.id,u.active,u.session_version,
                (select p.clinic_id from team_profiles p where p.user_id=u.id and p.active order by p.clinic_id limit 1) as clinic_id
            from users u where u.google_subject=?
            """,identity.subject());
        if (!users.isEmpty()) {
            var user = users.getFirst();
            if (!Boolean.TRUE.equals(user.get("active")) || user.get("clinic_id")==null) return redirect("/login?google=failed");
            signIn(request,(UUID)user.get("id"),(UUID)user.get("clinic_id"),(Long)user.get("session_version"));
            var scope=access.current(request);
            access.audit(scope,"account.google_login","user",scope.user());
            return redirect("/workspace");
        }
        if (Boolean.TRUE.equals(db.queryForObject("select exists(select 1 from users where lower(email)=?)",Boolean.class,identity.email()))) {
            return redirect("/login?google=existing");
        }
        session.setAttribute("googleIdentity", identity);
        return redirect("/register?google=verified");
    }

    private boolean configured() {
        return !clientId.isBlank() && !clientSecret.isBlank();
    }

    private static ResponseEntity<Void> redirect(String destination) {
        return ResponseEntity.status(HttpStatus.SEE_OTHER).location(URI.create(destination))
            .header("Referrer-Policy","no-referrer").build();
    }
}
