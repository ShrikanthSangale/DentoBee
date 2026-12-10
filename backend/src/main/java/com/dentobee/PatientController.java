package com.dentobee;

import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.servlet.http.HttpServletRequest;
import java.util.List;
import java.time.LocalDate;
import java.util.Map;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;
import static com.dentobee.ClinicAccess.*;

@RestController
@RequestMapping("/api/v1/patients")
class PatientController {
    private final JdbcTemplate db;
    private final ClinicAccess access;
    private final ObjectMapper json;

    PatientController(JdbcTemplate db, ClinicAccess access, ObjectMapper json) {
        this.db = db;
        this.access = access;
        this.json = json;
    }

    @GetMapping
    List<Map<String,Object>> list(@RequestParam(defaultValue="") String q, @RequestParam(defaultValue="active") String status,
        @RequestParam(defaultValue="0") int page, @RequestParam(required=false) LocalDate registeredFrom,
        @RequestParam(required=false) LocalDate registeredTo, @RequestParam(defaultValue="name") String sort,
        HttpServletRequest request) {
        Scope s = access.current(request);
        return db.queryForList("""
            select p.id,p.number,p.name,p.phone,p.email,p.active,p.created_at from patients p
            join clinics c on p.tenant_id=c.tenant_id and p.clinic_id=c.id
            where p.tenant_id=? and p.clinic_id=?
            and strpos(lower(concat_ws(' ',p.number,p.name,p.phone,p.email)),lower(?))>0
            and (?='all' or active=(?='active'))
            and (?::date is null or (p.created_at at time zone c.timezone)::date>=?)
            and (?::date is null or (p.created_at at time zone c.timezone)::date<=?)
            order by case when ?='recent' then p.created_at end desc, p.name,p.id limit 25 offset ?
            """,
            s.tenant(), s.clinic(), q.strip(), status, status, registeredFrom, registeredFrom, registeredTo, registeredTo, sort, Math.max(0L, page)*25);
    }

    @GetMapping("/{id}")
    Map<String,Object> patient(@PathVariable UUID id, HttpServletRequest request) {
        Scope s = access.current(request);
        var result = db.queryForList("""
            select id,number,name,phone,email,active,created_at,details::text,
            case when ? then history::text end as history from patients where tenant_id=? and clinic_id=? and id=?
            """, s.clinical(), s.tenant(), s.clinic(), id);
        if (result.isEmpty()) throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Patient not found.");
        var patient = result.getFirst();
        patient.put("consents",db.queryForList("""
            select kind,version,granted,created_at,actor_id from patient_consents where tenant_id=? and clinic_id=? and patient_id=?
            order by created_at desc
            """,s.tenant(),s.clinic(),id));
        if (s.clinical()) patient.put("activity",db.queryForList("""
            select action,occurred_at from audit_events where tenant_id=? and clinic_id=? and entity_id=? and entity_type='patient'
            order by occurred_at desc limit 100
            """,s.tenant(),s.clinic(),id));
        patient.put("appointments",db.queryForList("""
            select a.id,a.starts_at,a.status,a.reason,d.name as doctor from appointments a
            join team_profiles d on a.tenant_id=d.tenant_id and a.clinic_id=d.clinic_id and a.doctor_id=d.user_id
            where a.tenant_id=? and a.clinic_id=? and a.patient_id=? order by a.starts_at desc limit 100
            """,s.tenant(),s.clinic(),id));
        return patient;
    }

    @PostMapping
    @Transactional
    Map<String,Object> create(@RequestBody Map<String,Object> body, HttpServletRequest request) {
        Scope s = access.current(request);
        s.require("owner","dentist","receptionist");
        String name = required(body,"name");
        String phone = required(body,"phone");
        String email = value(body,"email");
        var sequence = db.queryForMap("""
            update clinics set patient_sequence=patient_sequence+1 where tenant_id=? and id=?
            returning patient_sequence,coalesce(nullif(settings->>'patientPrefix',''),'PT') as prefix
            """,s.tenant(),s.clinic());
        checkDuplicate(s, null, phone, email, body);
        String number = "%s-%06d".formatted(sequence.get("prefix"), sequence.get("patient_sequence"));
        UUID id = db.queryForObject("""
            insert into patients(tenant_id,clinic_id,number,name,phone,email,details) values (?,?,?,?,?,?,?::jsonb) returning id
            """,UUID.class,s.tenant(),s.clinic(),number,name,phone,email,payload(body,"details"));
        access.audit(s,"patient.created","patient",id);
        return patient(id,request);
    }

    @PostMapping("/{id}/export")
    @Transactional
    Map<String,Object> export(@PathVariable UUID id,HttpServletRequest request) {
        Scope s = access.current(request);
        s.require("owner","dentist");
        var record = patient(id,request);
        access.audit(s,"patient.exported","patient",id);
        return record;
    }

    @PutMapping("/{id}")
    @Transactional
    Map<String,Object> update(@PathVariable UUID id,@RequestBody Map<String,Object> body,HttpServletRequest request) {
        Scope s = access.current(request);
        s.require("owner","dentist","receptionist");
        String phone = required(body,"phone");
        String email = value(body,"email");
        db.queryForObject("select id from clinics where tenant_id=? and id=? for update", UUID.class,s.tenant(),s.clinic());
        checkDuplicate(s,id,phone,email,body);
        int count = db.update("""
            update patients set name=?,phone=?,email=?,details=?::jsonb,active=?
            where tenant_id=? and clinic_id=? and id=? and merged_into is null
            """,required(body,"name"),phone,email,payload(body,"details"),!Boolean.FALSE.equals(body.get("active")),
            s.tenant(),s.clinic(),id);
        found(count);
        access.audit(s,"patient.updated","patient",id);
        return patient(id,request);
    }

    @PutMapping("/{id}/history")
    @Transactional
    void history(@PathVariable UUID id,@RequestBody Map<String,Object> body,HttpServletRequest request) {
        Scope s = access.current(request);
        s.require("owner","dentist");
        found(db.update("update patients set history=?::jsonb where tenant_id=? and clinic_id=? and id=?",
            json.valueToTree(body).toString(),s.tenant(),s.clinic(),id));
        access.audit(s,"patient.history_updated","patient",id);
    }

    @PostMapping("/{id}/consents")
    @Transactional
    void consent(@PathVariable UUID id,@RequestBody Map<String,Object> body,HttpServletRequest request) {
        Scope s = access.current(request);
        s.require("owner","dentist","receptionist");
        String kind = required(body,"kind");
        if (!List.of("Communications","Clinical photographs","Privacy notice").contains(kind) ||
            !(body.get("granted") instanceof Boolean granted)) throw bad("Choose a consent type and decision.");
        found(db.update("""
            insert into patient_consents(tenant_id,clinic_id,patient_id,kind,version,granted,actor_id)
            select tenant_id,clinic_id,id,?,?,?,? from patients where tenant_id=? and clinic_id=? and id=?
            """,kind,required(body,"version"),granted,s.user(),s.tenant(),s.clinic(),id));
        access.audit(s,"patient.consent_recorded","patient",id);
    }

    @PostMapping("/{id}/merge")
    @Transactional
    void merge(@PathVariable UUID id,@RequestBody Map<String,Object> body,HttpServletRequest request) {
        Scope s = access.current(request);
        s.require("owner");
        UUID target;
        try { target=UUID.fromString(required(body,"target")); } catch (IllegalArgumentException e) { throw bad("Choose a valid destination record."); }
        if (id.equals(target)) throw bad("Choose another patient.");
        var rows=db.queryForList("""
            select id from patients where tenant_id=? and clinic_id=? and id in (?,?) and active and merged_into is null
            order by id for update
            """,s.tenant(),s.clinic(),id,target);
        if (rows.size()!=2) throw bad("Both patients must be active.");
        db.update("update appointments set patient_id=? where tenant_id=? and clinic_id=? and patient_id=?",target,s.tenant(),s.clinic(),id);
        db.update("update waitlist set patient_id=? where tenant_id=? and clinic_id=? and patient_id=?",target,s.tenant(),s.clinic(),id);
        db.update("update patients set active=false,merged_into=? where tenant_id=? and clinic_id=? and id=?",target,s.tenant(),s.clinic(),id);
        access.audit(s,"patient.merged","patient",id);
        access.audit(s,"patient.merge_received","patient",target);
    }

    private void checkDuplicate(Scope s,UUID id,String phone,String email,Map<String,Object> body) {
        if (Boolean.TRUE.equals(body.get("allowDuplicate"))) return;
        boolean duplicate = Boolean.TRUE.equals(db.queryForObject("""
            select exists(select 1 from patients p join clinics c on p.tenant_id=c.tenant_id and p.clinic_id=c.id
              where p.tenant_id=? and p.clinic_id=? and p.active and p.id is distinct from ?::uuid and (
              (c.settings->>'duplicateMethod' is distinct from 'Email only' and regexp_replace(?, '[^0-9]', '', 'g') <> ''
                and regexp_replace(p.phone,'[^0-9]','','g')=regexp_replace(?,'[^0-9]','','g'))
              or (c.settings->>'duplicateMethod' is distinct from 'Phone only' and ?<>'' and lower(p.email)=lower(?))))
            """,Boolean.class,s.tenant(),s.clinic(),id,phone,phone,email,email));
        if (duplicate) throw new ResponseStatusException(HttpStatus.CONFLICT,"An active patient matches this phone or email. Check the record before continuing.");
    }

    private String payload(Map<String,Object> body,String key) {
        Object value=body.get(key);
        return value instanceof Map<?,?> ? json.valueToTree(value).toString() : "{}";
    }

    private static void found(int count) {
        if (count==0) throw new ResponseStatusException(HttpStatus.NOT_FOUND,"Patient not found.");
    }
}
