package com.dentobee;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.servlet.http.HttpServletRequest;
import java.sql.SQLException;
import java.time.*;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;
import static com.dentobee.ClinicAccess.*;

@RestController
@RequestMapping("/api/v1")
class ScheduleController {
    private static final List<String> STATUSES = List.of("Requested","Confirmed","Checked in","In progress","Completed","Cancelled","No-show");
    private final JdbcTemplate db;
    private final ClinicAccess access;
    private final ObjectMapper json;

    ScheduleController(JdbcTemplate db, ClinicAccess access, ObjectMapper json) {
        this.db=db;
        this.access=access;
        this.json=json;
    }

    @GetMapping("/appointments")
    List<Map<String,Object>> list(@RequestParam LocalDate from,@RequestParam LocalDate to,
        @RequestParam(required=false) UUID doctor,HttpServletRequest request) {
        Scope s=access.current(request);
        ZoneId zone=zone(s);
        return db.queryForList("""
            select a.id,a.patient_id,a.doctor_id,a.chair,a.starts_at,a.ends_at,a.status,a.reason,a.details::text,
                p.name as patient,d.name as doctor
            from appointments a
            join patients p on a.tenant_id=p.tenant_id and a.clinic_id=p.clinic_id and a.patient_id=p.id
            join team_profiles d on a.tenant_id=d.tenant_id and a.clinic_id=d.clinic_id and a.doctor_id=d.user_id
            where a.tenant_id=? and a.clinic_id=? and a.starts_at>=? and a.starts_at<?
                and (?::uuid is null or a.doctor_id=?) order by a.starts_at
            """,s.tenant(),s.clinic(),start(from,zone),end(from,to,zone),doctor,doctor);
    }

    @PostMapping("/appointments")
    @Transactional
    Map<String,UUID> create(@RequestBody Map<String,Object> body,HttpServletRequest request) {
        UUID id=UUID.randomUUID();
        save(id,body,request,true);
        return Map.of("id",id);
    }

    @PutMapping("/appointments/{id}")
    @Transactional
    void update(@PathVariable UUID id,@RequestBody Map<String,Object> body,HttpServletRequest request) {
        save(id,body,request,false);
    }

    @PatchMapping("/appointments/{id}/status")
    @Transactional
    void status(@PathVariable UUID id,@RequestBody Map<String,Object> body,HttpServletRequest request) {
        Scope s=access.current(request);
        s.require("owner","dentist","receptionist","assistant");
        String status=status(body);
        int count;
        try {
            count=db.update("update appointments set status=? where tenant_id=? and clinic_id=? and id=?",
                status,s.tenant(),s.clinic(),id);
        } catch (DataIntegrityViolationException e) {
            throw bookingError(e);
        }
        if(count==0) throw new ResponseStatusException(HttpStatus.NOT_FOUND,"Appointment not found.");
        access.audit(s,"appointment.status_changed","appointment",id);
    }

    private void save(UUID id,Map<String,Object> body,HttpServletRequest request,boolean create) {
        Scope s=access.current(request);
        s.require("owner","dentist","receptionist");
        UUID doctor=uuid(body,"doctor");
        UUID patient=uuid(body,"patient");
        String status=status(body);
        String chair=value(body,"chair").toLowerCase(Locale.ROOT);
        OffsetDateTime starts;
        OffsetDateTime ends;
        var clinic=db.queryForMap("select timezone,settings::text from clinics where tenant_id=? and id=? for share",s.tenant(),s.clinic());
        ZoneId zone=ZoneId.of((String)clinic.get("timezone"));
        try {
            starts=exactTime(required(body,"start"),zone);
            ends=exactTime(required(body,"end"),zone);
        } catch (DateTimeException e) { throw bad("Choose valid and unambiguous times in the clinic timezone."); }
        if (!ends.isAfter(starts)) throw bad("The end time must follow the start time.");
        String arrivalTime = value(body, "arrivalTime");
        if (!arrivalTime.isEmpty()) {
            try {
                LocalTime arrival = LocalTime.parse(arrivalTime);
                OffsetDateTime arrivalAt = exactTime(starts.toLocalDate() + "T" + arrival, zone);
                if (arrivalAt.isAfter(starts)) throw bad("Patient arrival time must be at or before the appointment start.");
                arrivalTime = arrival.toString();
            } catch (DateTimeException e) {
                throw bad("Choose a valid and unambiguous arrival time in the clinic timezone.");
            }
        }
        var profiles=db.queryForList("""
            select p.details::text from team_profiles p join tenant_memberships m using(tenant_id,user_id)
            where p.tenant_id=? and p.clinic_id=? and p.user_id=? and p.active and m.role_code in ('owner','dentist')
            for share of p
            """,s.tenant(),s.clinic(),doctor);
        if (profiles.isEmpty()) throw bad("Choose an active clinician.");
        var patients=db.queryForList("select id from patients where tenant_id=? and clinic_id=? and id=? and active for share",
            s.tenant(),s.clinic(),patient);
        if (patients.isEmpty()) throw bad("Choose an active patient.");
        JsonNode settings=parse((String)clinic.get("settings"));
        validateBranchHours(starts,ends,settings);
        unlessOutsideHours(starts,ends,parse((String)profiles.getFirst().get("details")));
        int buffer=Math.clamp(settings.path("buffer").asInt(0),0,120);
        String reason=required(body,"reason");
        String details=json.valueToTree(Map.of("notes",value(body,"notes"),"source",value(body,"source"),
            "reminder",Boolean.TRUE.equals(body.get("reminder")), "arrivalTime",arrivalTime)).toString();
        try {
            if (create) {
                db.update("""
                    insert into appointments(id,tenant_id,clinic_id,patient_id,doctor_id,chair,starts_at,ends_at,occupied,status,reason,details,created_by)
                    values (?,?,?,?,?,nullif(?,''),?,?,tstzrange(?,?,'[)'),?,?,?::jsonb,?)
                    """,id,s.tenant(),s.clinic(),patient,doctor,chair,starts,ends,starts,ends.plusMinutes(buffer),status,reason,details,s.user());
            } else {
                int count=db.update("""
                    update appointments set patient_id=?,doctor_id=?,chair=nullif(?,''),starts_at=?,ends_at=?,
                    occupied=tstzrange(?,?,'[)'),status=?,reason=?,details=?::jsonb
                    where tenant_id=? and clinic_id=? and id=?
                    """,patient,doctor,chair,starts,ends,starts,ends.plusMinutes(buffer),status,reason,details,s.tenant(),s.clinic(),id);
                if(count==0) throw new ResponseStatusException(HttpStatus.NOT_FOUND,"Appointment not found.");
            }
        } catch (DataIntegrityViolationException e) {
            throw bookingError(e);
        }
        access.audit(s,create?"appointment.created":"appointment.updated","appointment",id);
    }

    @GetMapping("/appointments/reminders")
    List<Map<String,Object>> reminders(HttpServletRequest request) {
        Scope s=access.current(request);
        return db.queryForList("""
            select a.id,p.name as patient,a.starts_at,a.reason
            from appointments a join patients p on a.tenant_id=p.tenant_id and a.clinic_id=p.clinic_id and a.patient_id=p.id
            where a.tenant_id=? and a.clinic_id=? and a.starts_at>=now() and a.status in ('Requested','Confirmed')
            and a.details @> '{"reminder":true}' and not a.details @> '{"reminderReviewed":true}'
            order by a.starts_at limit 100
            """,s.tenant(),s.clinic());
    }

    @PatchMapping("/appointments/{id}/reminder")
    @Transactional
    void reviewReminder(@PathVariable UUID id,HttpServletRequest request) {
        Scope s=access.current(request);
        s.require("owner","dentist","receptionist","assistant");
        int count=db.update("""
            update appointments set details=details || '{"reminderReviewed":true}'::jsonb
            where tenant_id=? and clinic_id=? and id=? and details @> '{"reminder":true}'
            """,s.tenant(),s.clinic(),id);
        if (count==0) throw new ResponseStatusException(HttpStatus.NOT_FOUND,"Reminder not found.");
        access.audit(s,"appointment.reminder_reviewed","appointment",id);
    }

    private RuntimeException bookingError(DataIntegrityViolationException error) {
        if (error.getMostSpecificCause() instanceof SQLException sql && "23P01".equals(sql.getSQLState())) {
            return new ResponseStatusException(HttpStatus.CONFLICT,"That doctor or chair is already booked. Choose another slot.");
        }
        return error;
    }

    @GetMapping("/dashboard")
    Map<String,Object> dashboard(@RequestParam LocalDate from,@RequestParam LocalDate to,
        @RequestParam(required=false) UUID doctor,HttpServletRequest request) {
        Scope s=access.current(request);
        ZoneId zone=zone(s);
        LocalDate today=LocalDate.now(zone);
        OffsetDateTime start=start(from,zone);
        OffsetDateTime end=end(from,to,zone);
        var patients=db.queryForMap("""
            select count(*) filter(where active) as active_patients, count(*) filter(where created_at>=? and created_at<?) as new_patients
            from patients where tenant_id=? and clinic_id=?
            """,start,end,s.tenant(),s.clinic());
        var counts=db.queryForList("""
            select status,count(*) as count from appointments where tenant_id=? and clinic_id=? and starts_at>=? and starts_at<?
            and (?::uuid is null or doctor_id=?) group by status order by status
            """,s.tenant(),s.clinic(),start,end,doctor,doctor);
        var workload=db.queryForList("""
            select p.name,count(*) as count from appointments a
            join team_profiles p on a.tenant_id=p.tenant_id and a.clinic_id=p.clinic_id and a.doctor_id=p.user_id
            where a.tenant_id=? and a.clinic_id=? and a.starts_at>=? and a.starts_at<?
            and (?::uuid is null or a.doctor_id=?) group by p.user_id,p.name order by count desc,p.name
            """,s.tenant(),s.clinic(),start,end,doctor,doctor);
        var trend=db.queryForList("""
            select (created_at at time zone ?)::date as day,count(*) as count from patients
            where tenant_id=? and clinic_id=? and created_at>=? and created_at<? group by day order by day
            """,zone.getId(),s.tenant(),s.clinic(),start,end);
        return Map.of("patients",patients,"statuses",counts,"workload",workload,"trend",trend,
            "today",list(today,today,doctor,request),"upcoming",list(today.plusDays(1),today.plusDays(14),doctor,request));
    }

    @GetMapping("/waitlist")
    List<Map<String,Object>> waitlist(HttpServletRequest request) {
        Scope s=access.current(request);
        return db.queryForList("""
            select w.id,p.name,w.notes,w.created_at from waitlist w
            join patients p on w.tenant_id=p.tenant_id and w.clinic_id=p.clinic_id and w.patient_id=p.id
            where w.tenant_id=? and w.clinic_id=? order by w.created_at
            """,s.tenant(),s.clinic());
    }

    @PostMapping("/waitlist")
    @Transactional
    void wait(@RequestBody Map<String,Object> body,HttpServletRequest request) {
        Scope s=access.current(request);
        s.require("owner","dentist","receptionist");
        int count=db.update("""
            insert into waitlist(tenant_id,clinic_id,patient_id,notes)
            select tenant_id,clinic_id,id,? from patients where tenant_id=? and clinic_id=? and id=? and active
            """,value(body,"notes"),s.tenant(),s.clinic(),uuid(body,"patient"));
        if(count==0) throw bad("Choose an active patient.");
    }

    @DeleteMapping("/waitlist/{id}")
    void remove(@PathVariable UUID id,HttpServletRequest request) {
        Scope s=access.current(request);
        s.require("owner","dentist","receptionist");
        db.update("delete from waitlist where id=? and tenant_id=? and clinic_id=?",id,s.tenant(),s.clinic());
    }

    private JsonNode parse(String value) {
        try { return json.readTree(value); } catch(com.fasterxml.jackson.core.JsonProcessingException e) { throw new IllegalStateException(e); }
    }

    private static OffsetDateTime exactTime(String raw,ZoneId zone) {
        LocalDateTime time=LocalDateTime.parse(raw);
        var offsets=zone.getRules().getValidOffsets(time);
        if(offsets.size()!=1) throw new DateTimeException("Time has no unique offset");
        return time.atOffset(offsets.getFirst());
    }

    private static void validateBranchHours(OffsetDateTime start,OffsetDateTime end,JsonNode settings) {
        String date = start.toLocalDate().toString();
        for (JsonNode holiday : settings.path("holidays")) {
            if (date.equals(holiday.asText())) throw bad("The branch is closed for a holiday on this date.");
        }
        var week = settings.path("weeklyHours");
        if (!week.isObject()) {
            unlessOutsideHours(start,end,settings);
            return;
        }
        var day = week.path(start.getDayOfWeek().name());
        if (!day.isObject()) throw bad("The branch is closed on this day of the week.");
        if (!start.toLocalDate().equals(end.toLocalDate()) ||
            start.toLocalTime().isBefore(LocalTime.parse(day.path("open").asText())) ||
            end.toLocalTime().isAfter(LocalTime.parse(day.path("close").asText()))) {
            throw bad("Choose a time within branch hours (" + day.path("open").asText() + "–" + day.path("close").asText() + ").");
        }
    }

    private static void unlessOutsideHours(OffsetDateTime start,OffsetDateTime end,JsonNode settings) {
        var day=start.getDayOfWeek().name();
        String days=settings.path("days").asText("");
        String open=settings.path("open").asText("");
        String close=settings.path("close").asText("");
        try {
            if (!start.toLocalDate().equals(end.toLocalDate()) ||
                (!days.isBlank() && !List.of(days.toUpperCase(Locale.ROOT).split("\\s*,\\s*")).contains(day)) ||
                (!open.isBlank() && start.toLocalTime().isBefore(LocalTime.parse(open))) ||
                (!close.isBlank() && end.toLocalTime().isAfter(LocalTime.parse(close)))) {
                throw bad("That appointment falls outside clinic or doctor working hours.");
            }
        } catch(DateTimeException e) { throw bad("Working hours must use HH:mm format."); }
    }

    private ZoneId zone(Scope s) {
        return ZoneId.of(db.queryForObject("select timezone from clinics where tenant_id=? and id=?",String.class,s.tenant(),s.clinic()));
    }

    private static OffsetDateTime start(LocalDate date,ZoneId zone) { return date.atStartOfDay(zone).toOffsetDateTime(); }

    private static OffsetDateTime end(LocalDate from,LocalDate to,ZoneId zone) {
        if(to.isBefore(from)||to.isAfter(from.plusDays(366))) throw bad("Choose a date range of up to one year.");
        return start(to.plusDays(1),zone);
    }

    private static String status(Map<String,Object> body) {
        String status=required(body,"status");
        if(!STATUSES.contains(status)) throw bad("Choose a valid appointment status.");
        return status;
    }

    private static UUID uuid(Map<String,Object> body,String key) {
        try { return UUID.fromString(required(body,key)); } catch(IllegalArgumentException e) { throw bad("Choose a valid "+key+"."); }
    }
}
