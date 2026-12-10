# DentoBee --- Product Requirements & AI Development Specification

**Document type:** Product Requirements Document (PRD) + Technical
Implementation Guide\
**Product:** DentoBee\
**Version:** 1.0\
**Status:** Initial development specification\
**Primary audience:** AI coding agents, product owner, frontend and
backend developers\
**Backend:** Java + Spring\
**Frontend:** React.js\
**Database:** PostgreSQL (recommended)\
**Deployment direction:** Cloud-hosted, multi-tenant SaaS\
**Brand:** DentoBee --- Dental Clinic Management System

------------------------------------------------------------------------

## 1. Purpose of this document

This document defines the product scope, user journeys, functional
requirements, technical expectations, development phases, acceptance
criteria, and quality standards for DentoBee.

An AI coding agent must use this document as the source of truth when
planning and implementing the application. It must not implement only
static screens or mock interactions. Every implemented feature must be
connected to working backend APIs, persistent database records,
validation, permissions, and appropriate UI states unless a requirement
is explicitly marked as a future phase.

### Instructions for AI coding agents

1.  Read this entire document before changing code.
2.  Inspect the existing repository, architecture, coding conventions,
    dependencies, and current implementation before making changes.
3.  Do not overwrite working code or replace the project architecture
    without a clear reason and explicit approval.
4.  Create and maintain an implementation plan and phase checklist.
5.  Implement one phase or clearly bounded module at a time.
6.  For each feature, deliver frontend, backend, database changes,
    authorization, validation, tests, and documentation together.
7.  Do not use hard-coded demo data as a substitute for real
    functionality. Seed data may be provided for local development and
    must be clearly separated from production data.
8.  Do not leave non-functional buttons, fake charts, placeholder links,
    or forms that do not save data.
9.  Do not silently omit requirements. If a requirement cannot be
    implemented, document the blocker and propose a safe alternative.
10. Never claim a feature is complete until its acceptance criteria and
    tests pass.
11. Keep API contracts, database migrations, and frontend types
    synchronized.
12. Use environment variables for secrets and environment-specific
    configuration. Never commit credentials, tokens, or real patient
    data.
13. Make reasonable implementation decisions within this specification.
    Ask the product owner only when a decision materially affects scope,
    cost, privacy, clinical safety, or an irreversible architectural
    choice.
14. At the end of each phase, provide a summary of files changed,
    migrations, APIs, tests run, known limitations, and manual
    verification steps.

------------------------------------------------------------------------

# 2. Product vision

DentoBee is a professional dental clinic practice-management SaaS. It
helps dentists and clinic teams manage patient records, appointments,
dental charting, treatment plans, prescriptions, billing, documents,
communication, inventory, and clinic performance from one secure
platform.

DentoBee must be designed as a real commercial product suitable for:

-   Independent dentists
-   Small and medium dental clinics
-   Multi-doctor dental practices
-   Multi-branch dental clinics
-   Dental hospitals and larger organizations

### Product principles

-   **Clinical workflow first:** Dental-specific workflows must be more
    prominent than generic CRM features.
-   **Reliable records:** Patient, visit, chart, treatment,
    prescription, and payment histories must be traceable.
-   **Simple for clinic staff:** Receptionists should be able to
    register patients and manage appointments with minimal training.
-   **Fast for dentists:** Common clinical actions should require
    minimal navigation and repeated data entry.
-   **Secure by default:** Tenant isolation, role-based permissions,
    audit logs, and privacy controls are mandatory.
-   **Extensible SaaS:** The data model must support multiple clinics,
    doctors, branches, and subscription plans.
-   **Responsive:** The web application must work on desktop, tablet,
    and mobile browsers.

### Suggested product tagline

**DentoBee --- Smarter Dental Clinic Management**

------------------------------------------------------------------------

# 3. Scope and delivery strategy

Build the product incrementally. The first release must provide a
dependable end-to-end clinic workflow rather than a large collection of
incomplete modules.

  -----------------------------------------------------------------------
  Phase                   Name                    Main outcome
  ----------------------- ----------------------- -----------------------
  0                       Product foundation      Architecture, tenancy,
                                                  authentication, design
                                                  system

  1                       Clinic operations MVP   Clinic setup,
                                                  dashboard, patients,
                                                  appointments, doctors
                                                  and staff

  2                       Dental clinical         Dental charting,
                          workflows               visits, treatment
                                                  plans, prescriptions,
                                                  clinical documents

  3                       Finance and operations  Invoices, payments,
                                                  inventory, suppliers
                                                  and reports

  4                       Patient engagement      Patient portal, online
                                                  booking, notifications
                                                  and WhatsApp
                                                  integration

  5                       Advanced clinic         Branches, advanced
                          management              analytics, configurable
                                                  workflows and exports

  6                       AI assistance and       Carefully controlled
                          integrations            AI-assisted
                                                  administrative and
                                                  documentation tools
  -----------------------------------------------------------------------

A phase is not complete merely because its screens exist. Its APIs,
database persistence, authorization, validation, error handling, tests,
and acceptance criteria must also be complete.

------------------------------------------------------------------------

# 4. Users, roles and permissions

The application must support role-based access control (RBAC).
Permissions must be enforced by the backend on every protected endpoint.
Hiding a button in React is not authorization.

## 4.1 Platform-level roles

### SaaS Platform Administrator

-   Manage tenant/clinic accounts.
-   Activate, suspend, or deactivate tenants.
-   Manage subscription plans and platform-level settings.
-   View platform operational metrics.
-   Manage support access through a controlled, audited process.
-   Must not casually browse patient clinical records.

### Clinic Owner / Clinic Administrator

-   Manage clinic profile, branches, doctors, staff, and clinic
    settings.
-   Manage clinic-level access and permissions.
-   View clinic-wide reports and financial summaries.
-   Configure services, fees, working hours, and notification
    preferences.
-   Access patient and operational data according to assigned
    permissions.

## 4.2 Clinic roles

### Dentist / Doctor

-   View assigned patients and permitted clinic records.
-   Create and update clinical visit notes.
-   Record dental chart findings.
-   Create treatment plans and prescriptions.
-   Review relevant patient history and documents.
-   Sign or finalize clinical records according to clinic policy.
-   Must not access financial or administrative features unless granted.

### Receptionist

-   Register and update permitted patient demographics.
-   Schedule, reschedule, and cancel appointments.
-   Manage check-in and waiting lists.
-   Record payments if permission is granted.
-   Must not edit finalized clinical notes or prescriptions by default.

### Dental Assistant

-   View assigned appointments and relevant patient instructions.
-   Assist with charting and visit preparation when authorized.
-   Upload clinical documents and images when authorized.
-   Must not independently finalize a dentist's clinical assessment.

### Accountant / Billing Staff

-   Manage invoices, payments, receipts, refunds, and financial reports.
-   View only the patient information necessary for billing.
-   Must not edit clinical records.

### Inventory Manager

-   Manage products, suppliers, purchase records, stock movements, and
    alerts.
-   Access patient information only when necessary and authorized.

### Read-only / Auditor

-   View specifically permitted records.
-   Cannot create, modify, or delete records.
-   Access should be logged.

## 4.3 Permission design

Use permission keys such as:

-   `patients.read`, `patients.create`, `patients.update`,
    `patients.archive`
-   `appointments.read`, `appointments.create`, `appointments.update`,
    `appointments.cancel`
-   `clinical_records.read`, `clinical_records.create`,
    `clinical_records.update`, `clinical_records.finalize`
-   `dental_chart.read`, `dental_chart.update`
-   `treatment_plans.read`, `treatment_plans.create`,
    `treatment_plans.approve`
-   `prescriptions.read`, `prescriptions.create`,
    `prescriptions.finalize`
-   `billing.read`, `billing.create`, `payments.record`,
    `refunds.create`
-   `inventory.read`, `inventory.manage`
-   `reports.read`, `settings.manage`, `staff.manage`

The clinic owner should be able to assign roles and, where appropriate,
configure granular permissions. Prevent privilege escalation and prevent
users from granting permissions they do not possess.

------------------------------------------------------------------------

# 5. Core user journeys

The application must support these complete workflows.

## 5.1 New patient to first consultation

1.  Receptionist searches for an existing patient using patient number,
    phone number, or name.
2.  If no match exists, receptionist registers a patient.
3.  The system generates a unique patient number within the clinic.
4.  Receptionist books an appointment with a doctor and available slot.
5.  Patient arrives and is checked in.
6.  Dentist opens the patient profile and reviews medical and dental
    history.
7.  Dentist creates a visit/encounter and records clinical notes.
8.  Dentist records findings on the dental chart.
9.  Dentist creates a treatment plan where needed.
10. Dentist creates a prescription if clinically appropriate.
11. Clinic generates an invoice and records payment if applicable.
12. The visit is completed and remains available in the patient's
    timeline.

## 5.2 Existing patient follow-up

1.  Search and open the patient profile.
2.  Review previous visits, chart history, treatment plans,
    prescriptions, and documents.
3.  Book or open the follow-up appointment.
4.  Record progress against the relevant treatment plan.
5.  Update chart findings only when clinically appropriate.
6.  Record invoice/payment if applicable.
7.  Schedule the next follow-up.

## 5.3 Treatment plan to payment

1.  Dentist creates a treatment plan.
2.  Adds one or more procedures and associated teeth where applicable.
3.  Records estimated fees and planned stages.
4.  Shares the plan with the patient for review.
5.  Records patient acceptance, rejection, or request for changes.
6.  Converts completed billable work into an invoice.
7.  Records full or partial payment.
8.  Updates treatment and outstanding balance status.
9.  Preserves the original estimate and all revisions.

## 5.4 Appointment reminder

1.  Appointment is created or updated.
2.  Notification preference and patient consent are checked.
3.  A reminder job is scheduled.
4.  The configured provider sends the reminder.
5.  Delivery status and provider response are recorded.
6.  Failed notifications can be retried safely without duplicate
    messages.

------------------------------------------------------------------------

# 6. Phase 0 --- Product foundation

## 6.1 Repository and architecture assessment

Before implementation, inspect and document:

-   Existing frontend and backend folder structures.
-   Python and Node versions.
-   Existing dependency management.
-   Existing database and migration tooling.
-   Existing authentication and API conventions.
-   Existing design system and reusable components.
-   Existing test and deployment setup.

Do not assume a blank repository. Preserve useful existing
implementation.

## 6.2 Recommended architecture

### Backend

-   Python with FastAPI.
-   PostgreSQL as the primary relational database.
-   SQLAlchemy 2.x or the existing established ORM.
-   Alembic for database migrations.
-   Pydantic schemas for request and response validation.
-   Service layer for business logic.
-   Repository/data-access layer where it improves separation.
-   Background job system for reminders, exports, and long-running
    tasks.
-   Structured application logging.

### Frontend

-   React.js.
-   Use the existing build tool if the repository already has one;
    otherwise Vite is recommended.
-   React Router for routing.
-   TanStack Query or an equivalent established server-state library.
-   A consistent component library/design system using the existing UI
    conventions.
-   Form validation with a consistent schema-based approach.
-   Centralized API client, authentication handling, and error handling.

### Infrastructure

-   PostgreSQL database.
-   S3-compatible private object storage for uploaded files.
-   Redis and a background worker when asynchronous processing is
    introduced.
-   HTTPS for all production traffic.
-   Separate development, staging, and production configuration.

## 6.3 Multi-tenant data architecture

DentoBee is a multi-tenant SaaS. Design tenant isolation before building
business modules.

Recommended initial model:

-   `tenants`: customer organizations/accounts.
-   `clinics`: clinic locations belonging to a tenant.
-   `branches`: physical branches, if separated from clinic account
    structure.
-   `users`: login identities.
-   `tenant_memberships`: user-to-tenant relationship and role.
-   `clinic_memberships`: user access to one or more clinics.
-   `roles`, `permissions`, `role_permissions`: authorization
    configuration.

Every tenant-owned business record must have a tenant identifier.
Clinic-specific records should also have a clinic identifier where
applicable.

Requirements:

-   Resolve tenant context from authenticated membership, not from an
    untrusted request body alone.
-   Validate that related records belong to the same tenant and
    permitted clinic.
-   Apply tenant scoping consistently in all queries.
-   Consider PostgreSQL row-level security as an additional defense, not
    a replacement for application authorization.
-   Add automated tests proving that one tenant cannot access another
    tenant's data.
-   Never rely only on frontend filtering for tenant isolation.

## 6.4 Authentication and account security

Implement:

-   Login with email or configured username.
-   Secure password hashing using a modern password hashing algorithm.
-   Short-lived access tokens and securely managed refresh-token flow.
-   Logout and refresh-token revocation.
-   Forgot-password and reset-password flow.
-   Email verification where required.
-   Account activation/deactivation.
-   Session/device management where feasible.
-   Rate limiting for login, OTP, and password reset endpoints.
-   Generic authentication error messages that do not reveal whether an
    account exists.
-   Optional multi-factor authentication in a later release.

Do not store plaintext passwords or long-lived secrets in browser local
storage. Prefer secure, HttpOnly, SameSite cookies for refresh/session
credentials when compatible with the deployment architecture. Document
the selected token storage strategy and CSRF protections.

## 6.5 Audit trail foundation

Create an audit event mechanism for sensitive actions, including:

-   User login/security events.
-   Patient record creation and demographic changes.
-   Clinical note creation, edits, and finalization.
-   Dental chart changes.
-   Treatment plan approval and revision.
-   Prescription creation and finalization.
-   Invoice changes, payments, refunds, and cancellations.
-   User role and permission changes.
-   File access or sharing where appropriate.

Each event should capture actor, tenant, clinic, action, entity type,
entity ID, timestamp, and appropriate change metadata. Avoid copying
unnecessary sensitive clinical content into logs. Audit records should
be protected from ordinary users' modification or deletion.

## 6.6 Design system and brand

Use the DentoBee identity:

-   Primary teal: `#0BB7A9`
-   Navy: `#102D43`
-   Yellow accent: `#FFC928`
-   White: `#FFFFFF`

Visual direction:

-   Professional healthcare SaaS.
-   Clean, calm, modern interface.
-   Light background with clear content surfaces.
-   Strong typography hierarchy.
-   Consistent spacing, border radius, icons, buttons, tables, forms,
    and modals.
-   Use teal for primary actions, navy for text/navigation, and yellow
    sparingly for highlights.
-   Do not overuse gradients, shadows, animations, or decorative cards.
-   Design for desktop-first clinic workflows while remaining responsive
    on tablets and phones.
-   Provide accessible contrast, keyboard navigation, visible focus
    states, and descriptive labels.

Create reusable components for:

-   Application shell and sidebar.
-   Top navigation and clinic selector.
-   Page header and breadcrumbs.
-   Search and filter bars.
-   Data tables with pagination.
-   Form fields and validation messages.
-   Dialogs, drawers, confirmation prompts, and toasts.
-   Status badges.
-   Empty, loading, and error states.
-   Date/time and currency display.
-   File upload and preview.

### Phase 0 acceptance criteria

-   Architecture and folder structure are documented.
-   Local development setup works from a clean checkout.
-   Database migrations can be applied and rolled back safely where
    supported.
-   Login, logout, and token/session lifecycle work.
-   Tenant and clinic membership are represented in the database.
-   Backend permission checks are active.
-   Cross-tenant access tests pass.
-   Audit logging foundation is available.
-   React application shell and design system are established.
-   API documentation is available through FastAPI OpenAPI/Swagger in
    non-production environments.
-   Automated backend and frontend test commands are documented.

------------------------------------------------------------------------

# 7. Phase 1 --- Clinic operations MVP

## 7.1 Clinic onboarding and setup

### Features

-   Create a tenant/clinic account.
-   Capture legal/display clinic name, address, phone, email, website,
    and logo.
-   Capture clinic timezone, locale, currency, and date format.
-   Configure working days and working hours.
-   Configure appointment duration defaults.
-   Configure consultation fees and common service categories.
-   Configure invoice prefix and patient-number prefix.
-   Add clinic branches if the chosen initial account model supports
    them.
-   Invite clinic owner, doctors, and staff.
-   Show an onboarding checklist.

### Validation and rules

-   Clinic name and required contact details must be validated.
-   Timezone must be stored explicitly.
-   All clinic-owned records must be tenant-scoped.
-   Clinic setup changes must be permission-protected.
-   Do not assume all clinics use the same currency or timezone.

## 7.2 Dashboard

Create a useful operational dashboard, not a decorative landing page.

### Summary cards

-   Total active patients.
-   New patients during selected period.
-   Today's appointments.
-   Completed appointments today.
-   Cancelled/no-show appointments.
-   Pending treatment plans.
-   Today's collections.
-   Outstanding receivables.

### Dashboard sections

-   Today's appointment schedule.
-   Upcoming appointments.
-   Appointment status distribution.
-   New patient trend.
-   Revenue/collection trend.
-   Top procedures by count or revenue, subject to permissions.
-   Doctor workload summary.
-   Outstanding payment summary.
-   Tasks or follow-ups due.

### Filters

-   Today, this week, this month, custom date range.
-   Branch selector for users with branch access.
-   Doctor selector where relevant.

### Rules

-   All metrics must come from real authorized API data.
-   Respect tenant, clinic, branch, and role permissions.
-   Clearly distinguish invoice value, amount collected, and outstanding
    amount.
-   Handle empty datasets gracefully.
-   Charts must have meaningful labels, tooltips, and accessible
    alternatives.

## 7.3 Patient management

### Patient registration fields

Required fields should be configurable where possible. Suggested fields:

-   Patient number (system-generated).
-   First name and last name.
-   Date of birth or age as appropriate.
-   Gender, with configurable options and respectful handling.
-   Mobile number.
-   Email (optional).
-   Address.
-   Emergency contact name and phone.
-   Preferred communication channel.
-   Patient notes (non-clinical administrative notes).
-   Registration date.
-   Referring source, if used by the clinic.

### Patient profile

Use tabs or clear sections:

1.  Overview.
2.  Personal details.
3.  Medical history.
4.  Dental history.
5.  Visits/encounters.
6.  Dental chart.
7.  Treatment plans.
8.  Prescriptions.
9.  Documents and images.
10. Invoices and payments.
11. Appointments.
12. Activity/audit history, subject to permissions.

### Patient search and list

-   Search by patient number, name, phone, or email.
-   Filters by registration date, status, branch, and assigned doctor
    where permitted.
-   Sort and paginate on the backend.
-   Avoid loading all patient records into the browser.
-   Support duplicate detection using configurable matching rules.
-   Allow authorized staff to merge duplicate profiles only through a
    controlled, audited process.
-   Use archive/inactive status rather than hard deletion for records
    that must be retained.

### Medical and dental history

Provide structured fields for relevant history, such as:

-   Known allergies and reaction details.
-   Current medications.
-   Relevant medical conditions.
-   Previous surgeries/hospitalizations.
-   Relevant dental history.
-   Previous dental procedures.
-   Smoking/tobacco or other clinically relevant history where
    appropriate.
-   Pregnancy-related considerations only where clinically relevant and
    collected appropriately.
-   Notes and last-reviewed date.

Do not create automated diagnosis or treatment recommendations from
these fields.

### Patient consent and privacy

-   Record applicable consent type, version, date/time, and collecting
    user.
-   Support consent for communication and use of clinical photographs
    separately.
-   Allow consent withdrawal where applicable and preserve the event
    history.
-   Restrict sensitive data to authorized roles.
-   Support patient data export and correction workflows subject to
    applicable law and clinic policy.

## 7.4 Appointment management

### Calendar views

-   Day.
-   Week.
-   Month.
-   Doctor view.
-   Branch view.
-   List view.

### Appointment fields

-   Patient.
-   Clinic/branch.
-   Doctor.
-   Appointment date and start/end time.
-   Appointment type/reason.
-   Duration.
-   Assigned dental chair/room if enabled.
-   Status.
-   Notes.
-   Booking source.
-   Created-by user.

### Appointment statuses

-   Requested.
-   Confirmed.
-   Checked in.
-   In progress.
-   Completed.
-   Cancelled.
-   No-show.

### Features

-   Create, edit, reschedule, and cancel appointments.
-   Walk-in registration.
-   Search patient while booking.
-   Create a new patient from the booking flow.
-   Doctor availability and working hours.
-   Chair/room availability.
-   Configurable appointment types and default durations.
-   Waiting list.
-   Appointment notes.
-   Appointment history.
-   Optional recurring appointments for follow-up schedules.

### Conflict prevention

-   Prevent overlapping appointments for the same doctor.
-   Prevent overlapping use of the same chair/room.
-   Check clinic working hours and doctor availability.
-   Handle concurrent booking requests safely at the database/service
    layer.
-   Use a clear conflict response so the UI can suggest other slots.
-   Define buffer times if the clinic configures them.

### Appointment reminders

The initial phase may store reminder preferences and provide an internal
reminder queue. External delivery is implemented in Phase 4.

## 7.5 Doctor and staff management

### Doctor profile

-   Name and contact details.
-   Professional qualification.
-   Registration/council details where applicable.
-   Specialization.
-   Profile photo.
-   Associated clinics/branches.
-   Working hours and availability.
-   Appointment duration defaults.
-   Consultation fee defaults.
-   Active/inactive status.

### Staff profile

-   Name and contact details.
-   Job title.
-   Assigned clinic/branch.
-   Role and permissions.
-   Joining date.
-   Active/inactive status.

### Features

-   Invite staff by email.
-   Activate/deactivate access.
-   Assign roles and clinic memberships.
-   Configure doctor schedules.
-   Prevent unauthorized self-promotion or permission changes.
-   Record role and access changes in audit history.

### Phase 1 acceptance criteria

-   A clinic owner can set up a clinic and invite users.
-   Authorized staff can register, search, view, and update patient
    demographics.
-   Duplicate patient warnings work.
-   Patient history can be recorded and viewed with permissions.
-   Appointments can be created, updated, cancelled, checked in, and
    completed.
-   Doctor and chair conflicts are prevented.
-   Calendar and list views show persisted appointment data.
-   Dashboard figures are calculated from real database records.
-   Role-based restrictions are verified through API tests.
-   All key flows have frontend and backend tests.

------------------------------------------------------------------------

# 8. Phase 2 --- Dental clinical workflows

This phase is the main dental-specific differentiator of DentoBee.

## 8.1 Clinical visits / encounters

A visit/encounter represents a clinical interaction with a patient. Do
not store all clinical information as one editable text field.

### Encounter fields

-   Patient and clinic.
-   Appointment reference, if applicable.
-   Treating dentist.
-   Visit date/time.
-   Visit type.
-   Chief complaint.
-   History of present illness.
-   Relevant medical history review.
-   Examination findings.
-   Assessment/diagnosis entered by the clinician.
-   Procedure notes.
-   Plan.
-   Follow-up instructions.
-   Attachments.
-   Status: draft, in progress, finalized, amended.

### Features

-   Start an encounter from an appointment or patient profile.
-   View previous encounters.
-   Save draft notes.
-   Finalize a clinical note.
-   Amend finalized notes through an addendum/amendment workflow.
-   Record author and timestamps.
-   Support templates configurable by clinic.
-   Use structured sections with optional free-text notes.

### Clinical record integrity

-   Finalized clinical records must not be silently overwritten.
-   Corrections must preserve the original record and create an
    attributable amendment.
-   Capture who finalized or amended a record and when.
-   Do not allow receptionist or billing roles to edit clinical notes by
    default.

## 8.2 Dental charting / Odontogram

This is a critical module and must be implemented as an interactive,
usable dental chart, not a static image.

### Chart requirements

-   Support adult permanent dentition.
-   Support primary/deciduous dentition.
-   Use configurable tooth numbering systems; FDI should be the initial
    default.
-   Provide clear tooth labels and accessible controls.
-   Support tooth-level and surface-level findings.
-   Support chart history over time.
-   Display current findings separately from historical findings.
-   Allow authorized dentists to add, update, and resolve findings.
-   Record chart author, timestamp, encounter, and source.
-   Provide a clear legend for all chart symbols and statuses.

### Suggested tooth conditions and chart states

The clinic must be able to configure a terminology catalogue. Initial
examples:

-   Present/normal.
-   Missing.
-   Caries/decay.
-   Existing restoration.
-   Planned restoration.
-   Completed restoration.
-   Crown.
-   Bridge.
-   Implant.
-   Root canal treatment.
-   Extraction planned.
-   Extracted.
-   Fracture.
-   Sealant.
-   Other configurable finding.

Do not assume every condition applies to every tooth surface. Define
valid tooth-level and surface-level conditions.

### Interactions

-   Select a tooth.
-   Select a surface where applicable.
-   Add a finding.
-   Add notes.
-   Link finding to an encounter.
-   Link finding to a treatment procedure when appropriate.
-   Mark a finding as resolved or superseded without erasing history.
-   Compare chart at different encounter dates.
-   Print or export a chart summary where permitted.

### Data model guidance

Use structured entities such as:

-   `dental_charts`
-   `dental_chart_entries`
-   `tooth_definitions`
-   `tooth_surfaces`
-   `dental_conditions`
-   `chart_entry_history`

A chart entry should identify patient, clinic, tooth identifier,
optional surface, condition, status, encounter, author, timestamps, and
notes. Use controlled values/catalogue IDs rather than arbitrary UI-only
strings.

### Clinical validation

-   Confirm the numbering system and tooth/surface mapping against a
    trusted dental reference before production.
-   Have practicing dental professionals review the chart symbols,
    terminology, and interaction model.
-   Do not infer a diagnosis from a visual chart symbol.

## 8.3 Treatment catalogue

Allow clinic administrators to configure procedures/services.

### Procedure fields

-   Procedure code (optional/configurable).
-   Procedure name.
-   Category.
-   Description.
-   Default fee.
-   Default duration.
-   Applicable tooth/surface options.
-   Active/inactive status.
-   Tax configuration where applicable.
-   Branch-specific availability or pricing if required.

Examples include consultation, examination, scaling, filling, root canal
treatment, extraction, crown, bridge, implant, orthodontic procedure,
whitening, and dentures.

Avoid hard-coding the clinic's entire price list into application code.

## 8.4 Treatment planning

### Treatment plan

-   Patient.
-   Creating dentist.
-   Date created.
-   Plan title/summary.
-   Clinical notes.
-   Status.
-   Valid-until date where configured.
-   Patient approval status.
-   Estimated total.
-   Revision history.

### Treatment plan items

-   Procedure.
-   Tooth and surface references where applicable.
-   Description.
-   Quantity.
-   Unit fee.
-   Discount.
-   Tax.
-   Estimated amount.
-   Priority.
-   Planned stage/sequence.
-   Assigned dentist.
-   Status: proposed, accepted, scheduled, in progress, completed,
    deferred, declined, cancelled.

### Features

-   Add multiple procedures.
-   Group items into stages or visits.
-   Add optional alternatives.
-   Calculate estimates.
-   Record patient acceptance/rejection and timestamp.
-   Print/download a branded treatment estimate.
-   Track planned vs completed procedures.
-   Convert eligible completed items into billable invoice lines.
-   Maintain revisions without losing previously shared estimates.
-   Show remaining planned work and estimated balance.

### Rules

-   A treatment plan is not a diagnosis engine.
-   The dentist is responsible for clinical decisions and approval.
-   Patient approval must be recorded separately from clinical
    authorization.
-   Do not automatically mark a procedure completed because an invoice
    was paid.

## 8.5 Prescription management

### Prescription fields

-   Patient.
-   Prescribing dentist.
-   Encounter.
-   Prescription date.
-   Medicine name.
-   Strength.
-   Dosage.
-   Route.
-   Frequency.
-   Duration.
-   Quantity.
-   Instructions.
-   Refill information if applicable.
-   Allergy/context review indicator where supported.
-   Status: draft, finalized, cancelled.

### Features

-   Medicine catalogue with configurable entries.
-   Add multiple medicines.
-   Add non-medicine instructions.
-   Use configurable prescription templates.
-   Generate a clinic-branded PDF.
-   Include dentist name and professional registration details where
    applicable.
-   Include patient identity and prescription date.
-   View prescription history.
-   Print or share securely with the patient, subject to consent and
    access controls.

### Safety requirements

-   AI must not independently choose medicines, dosages, or prescribe.
-   The prescribing dentist must review and finalize the prescription.
-   Display allergy and relevant medication warnings from recorded data
    where implemented, but do not claim a complete drug-interaction
    checker unless a validated service is integrated.
-   Maintain finalized prescription history and
    amendments/cancellations.

## 8.6 Clinical documents and imaging

### Supported files

-   Dental X-rays and OPG images.
-   Intraoral photographs.
-   Before/after photographs.
-   Scanned reports.
-   Referral letters.
-   Consent documents.
-   Other clinic-configured document types.

### Features

-   Upload files against a patient and optionally an encounter.
-   Categorize and describe files.
-   Capture uploader and upload timestamp.
-   Preview supported image and PDF formats.
-   Download only with permission.
-   Search/filter by category and date.
-   Preserve original file.
-   Support replacement/version history where appropriate.
-   Use private object storage and short-lived signed URLs.
-   Validate file size, extension, MIME type, and actual file content.
-   Scan uploads for malware where infrastructure supports it.

### Image comparison

Provide a before/after comparison view only when the clinic has
appropriate patient consent. Show dates and labels clearly. Do not imply
that image comparisons prove clinical outcomes.

### Phase 2 acceptance criteria

-   Dentists can create, save, finalize, and amend clinical encounters.
-   Finalized records are immutable except through traceable amendments.
-   Interactive odontogram supports configured permanent and primary
    dentition.
-   Tooth and surface findings persist and have history.
-   Treatment plans support multiple items, revisions, estimates, and
    patient approval records.
-   Prescriptions are created and finalized by authorized clinicians.
-   PDFs render correctly and contain clinic/dentist/patient details.
-   Clinical images and documents are securely stored and
    permission-protected.
-   Clinical workflows are tested with realistic test data and reviewed
    by dental professionals before production use.

------------------------------------------------------------------------

# 9. Phase 3 --- Finance and clinic operations

## 9.1 Billing and invoices

### Invoice fields

-   Invoice number.
-   Patient.
-   Clinic/branch.
-   Related encounter and/or treatment plan.
-   Invoice date.
-   Due date.
-   Line items.
-   Subtotal.
-   Discount.
-   Tax.
-   Grand total.
-   Amount paid.
-   Balance due.
-   Status.
-   Created by.

### Features

-   Create invoices manually or from eligible completed treatment items.
-   Add consultation and procedure line items.
-   Apply authorized discounts.
-   Support configurable tax rules.
-   Support partial and full payments.
-   Generate branded PDF invoices.
-   Generate receipts.
-   Cancel/void invoices through a controlled workflow.
-   Credit note/refund workflow where applicable.
-   View patient billing history.
-   Search and filter invoices.

### Rules

-   Use decimal-safe numeric types for money; never floating-point
    arithmetic.
-   Store currency with financial records.
-   Preserve invoice snapshots: changes to a service catalogue must not
    change old invoices.
-   Do not silently edit finalized invoices.
-   Use sequential invoice numbering within the configured
    legal/business scope.
-   Validate totals on the backend; never trust totals supplied by the
    browser.
-   Maintain an audit trail for financial changes.

## 9.2 Payments and refunds

### Payment methods

-   Cash.
-   UPI.
-   Card.
-   Bank transfer.
-   Payment gateway.
-   Other configurable methods.

### Features

-   Record payment against one or more eligible invoices where
    supported.
-   Partial payments.
-   Advance payments and patient credit balance, if enabled.
-   Payment reference/transaction ID.
-   Payment date and receiving user.
-   Generate receipt.
-   Refund/adjustment workflow with reason and authorization.
-   Payment reconciliation report.

### Rules

-   Prevent duplicate payment recording using idempotency keys or
    equivalent controls.
-   Never store card credentials.
-   Gateway webhooks must be authenticated and idempotently processed.
-   Distinguish payment initiated, pending, successful, failed, and
    refunded.
-   Maintain immutable payment transaction history; use reversal/refund
    entries instead of deleting transactions.

## 9.3 Expenses and financial reporting

Optional initial finance features: - Record clinic expenses. - Expense
categories. - Supplier reference. - Payment date and method. - Attach
receipt. - Expense reports.

Reports: - Invoices issued. - Collections received. - Outstanding
balances. - Refunds. - Discounts. - Revenue by procedure. - Revenue by
dentist/branch. - Payment-method breakdown. - Date-range comparison.

Clearly label reports as operational summaries, not audited accounting
statements.

## 9.4 Inventory management

### Inventory catalogue

-   Item name and code.
-   Category.
-   Unit of measure.
-   Batch/lot number where relevant.
-   Supplier.
-   Purchase price.
-   Selling price if applicable.
-   Minimum stock level.
-   Expiry date where applicable.
-   Storage/location.
-   Active/inactive status.

### Features

-   Stock receipt.
-   Stock issue/consumption.
-   Stock adjustment with reason.
-   Supplier management.
-   Purchase orders.
-   Goods received.
-   Low-stock alerts.
-   Expiry alerts.
-   Stock movement history.
-   Inventory valuation using a documented method.
-   Branch-level stock if multi-branch is enabled.

### Rules

-   Do not directly overwrite stock quantity without creating a stock
    movement.
-   Prevent negative stock unless a clinic explicitly enables an audited
    exception.
-   Keep batch and expiry details where clinically or operationally
    relevant.
-   Track the user and reason for adjustments.

### Phase 3 acceptance criteria

-   Invoices calculate totals correctly on the backend.
-   Partial payments and outstanding balances reconcile.
-   Receipts and invoices render as PDFs.
-   Refunds and cancellations preserve transaction history.
-   Financial reports reconcile with underlying records.
-   Inventory quantities are derived from stock movements.
-   All financial and inventory changes are permission-protected and
    audited.

------------------------------------------------------------------------

# 10. Phase 4 --- Patient engagement and communication

## 10.1 Patient portal

Provide a secure, responsive patient-facing portal. It must be separate
from the clinic staff application or have a clearly separated patient
experience.

### Patient capabilities

-   Secure sign-in and account recovery.
-   View personal profile.
-   Request or book appointments from available slots.
-   View upcoming and past appointments.
-   Request cancellation/rescheduling subject to clinic policy.
-   View finalized treatment plans shared with the patient.
-   View prescriptions shared with the patient.
-   View/download invoices and receipts.
-   View payment status.
-   Upload requested documents.
-   Manage communication preferences.
-   View clinic contact information and directions.

### Privacy

-   Patients can access only their own records or records for which they
    are a verified authorized representative.
-   Do not expose internal clinical notes by default.
-   Clinics decide which finalized documents are shared.
-   Use appropriate identity verification before linking an account to a
    patient record.

## 10.2 Online appointment booking

-   Show clinic services, doctors, and available appointment slots.
-   Allow patient to choose an appointment type.
-   Collect minimum required information.
-   Verify phone/email where appropriate.
-   Prevent duplicate and conflicting bookings.
-   Support clinic approval or automatic confirmation settings.
-   Provide booking confirmation and cancellation policy.
-   Do not expose private clinic schedules or other patients'
    information.

## 10.3 Notification framework

Create a provider-independent notification service so the application is
not tightly coupled to one vendor.

Channels: - Email. - SMS. - WhatsApp Business Platform. - In-app
notifications.

Notification types: - Appointment confirmation. - Appointment
reminder. - Appointment rescheduled/cancelled. - Follow-up reminder. -
Payment reminder. - Invoice/receipt ready. - Patient portal
invitation. - Clinic announcements, if enabled.

### Notification requirements

-   Respect channel-specific consent and opt-out preferences.
-   Use approved WhatsApp templates where required.
-   Store provider message ID and delivery status.
-   Retry transient failures with bounded backoff.
-   Avoid duplicate sends.
-   Provide a delivery log to authorized staff.
-   Never include unnecessary sensitive clinical details in message
    content.
-   Provide editable, clinic-branded templates with safe variables.

## 10.4 Patient feedback

-   Send a feedback request after eligible visits.
-   Collect rating and optional comments.
-   Allow clinic staff to review feedback.
-   Track feedback trends.
-   Do not publish patient comments publicly without explicit
    permission.
-   Provide an internal process for handling complaints.

### Phase 4 acceptance criteria

-   Patients can securely access only their own shared records.
-   Booking respects real availability and prevents conflicts.
-   Communication preferences and consent are enforced.
-   Notification delivery and failure statuses are recorded.
-   WhatsApp integration uses approved templates and secure provider
    credentials.
-   Patient feedback is linked to the appropriate clinic/visit without
    exposing it publicly.

------------------------------------------------------------------------

# 11. Phase 5 --- Advanced clinic management

## 11.1 Multi-branch management

-   Create and configure branches under a tenant.
-   Assign users and doctors to branches.
-   Configure branch working hours, services, fees, and chairs.
-   Manage branch-specific appointment calendars.
-   Manage branch-level inventory.
-   View branch-level reports.
-   Provide consolidated tenant-level reporting for authorized users.
-   Support patient access across branches according to clinic policy.
-   Track which branch created or modified each record.

Tenant isolation remains mandatory across all branches.

## 11.2 Advanced scheduling and resource management

-   Dental chair/room management.
-   Equipment/resource availability where useful.
-   Appointment buffer times.
-   Doctor leave and holiday calendar.
-   Shift scheduling.
-   Waiting-list automation.
-   Recall and preventive follow-up schedules.
-   Appointment utilization reporting.

## 11.3 Advanced analytics

-   Patient acquisition and retention.
-   New vs returning patients.
-   Appointment conversion and no-show trends.
-   Treatment acceptance rate.
-   Treatment completion rate.
-   Outstanding receivables ageing.
-   Doctor workload.
-   Branch performance.
-   Procedure mix.
-   Inventory consumption and wastage.

Define each metric precisely. Include date range, denominator,
exclusions, and timezone rules so users can interpret the results
correctly.

## 11.4 Exports and operational tools

-   Export permitted lists to CSV/XLSX.
-   Export patient records through a controlled process.
-   Print appointment schedules.
-   Export financial summaries.
-   Bulk import patients using a validated template.
-   Provide import preview, validation errors, duplicate detection, and
    import summary.
-   Log who initiated exports/imports.
-   Protect exports containing personal or clinical data.

## 11.5 SaaS subscription and platform administration

If subscription billing is enabled:

-   Subscription plans and limits.
-   Trial period.
-   Subscription status.
-   User/branch/storage limits.
-   Upgrade/downgrade workflow.
-   Payment status.
-   Grace period and suspension policy.
-   Usage tracking.
-   Platform-level tenant administration.
-   Subscription audit history.

Do not lock clinics out of legally or operationally required patient
record access merely because a subscription payment fails. Define a safe
read/export and data-retention policy.

### Phase 5 acceptance criteria

-   Branch access is enforced on every relevant API.
-   Consolidated reporting uses authorized branch scope.
-   Bulk imports validate data and provide actionable error reports.
-   Exports are permission-protected and audited.
-   Subscription limits are enforced server-side.
-   Subscription state changes do not corrupt clinic data.

------------------------------------------------------------------------

# 12. Phase 6 --- AI assistance and integrations

AI features must be optional, transparent, auditable, and assistive.
They must never replace the dentist's clinical judgment.

## 12.1 AI receptionist

Potential capabilities: - Answer clinic FAQs using clinic-approved
content. - Explain clinic hours, location, and services. - Collect
appointment requests. - Help patients find available slots. - Route
complex queries to clinic staff. - Support configured languages.

Requirements: - Clearly identify the assistant as automated. - Do not
claim to be a dentist. - Do not diagnose, prescribe, or promise
treatment outcomes. - Escalate clinical concerns to qualified clinic
staff. - Protect personal data and obtain appropriate consent. - Do not
reveal another patient's information.

## 12.2 Voice-to-clinical-note drafting

-   Dentist records or uploads an authorized voice note.
-   Speech-to-text produces a draft transcript.
-   AI may organize the dentist's supplied information into configured
    note sections.
-   Dentist reviews and edits the draft.
-   Only the dentist can finalize the clinical record.
-   Preserve provenance indicating AI assistance where required.
-   Do not invent findings, diagnoses, medicines, or procedures.
-   Handle transcription errors and language variation visibly.

## 12.3 AI administrative assistant

-   Draft appointment reminders.
-   Draft follow-up messages.
-   Summarize non-diagnostic administrative activity.
-   Help staff locate application features.
-   Draft clinic FAQs and service descriptions.
-   Summarize operational reports using authorized data.

## 12.4 AI safety and governance

-   Use only data the current user is authorized to access.
-   Minimize personal data sent to external AI providers.
-   Configure provider retention and data-processing controls.
-   Do not use patient data for model training without a valid legal
    basis and explicit appropriate authorization.
-   Log AI feature usage without unnecessarily duplicating sensitive
    content.
-   Label generated content as a draft.
-   Require human review for all clinical documentation.
-   Provide a way to disable AI features per tenant.
-   Validate outputs and defend against prompt injection from uploaded
    documents or patient messages.

## 12.5 Integrations

Potential integrations, implemented only when selected and configured: -
WhatsApp Business Platform. - Email/SMS provider. - Payment gateway. -
Calendar provider. - Accounting/export systems. - Secure
imaging/document services. - Identity provider/SSO for larger
organizations.

### Phase 6 acceptance criteria

-   AI output is always clearly marked as generated/draft.
-   Clinical content cannot be finalized by AI alone.
-   AI requests respect user and tenant permissions.
-   Sensitive data is minimized and provider settings are documented.
-   AI failure does not block core clinic workflows.
-   Tenants can disable AI capabilities.

------------------------------------------------------------------------

# 13. Suggested database domain model

The exact schema should be finalized after repository inspection and
detailed design. Use normalized relational tables and explicit foreign
keys. Avoid a single giant JSON field for core business records.

Suggested entities:

## Tenant and access

-   `tenants`
-   `clinics`
-   `branches`
-   `users`
-   `tenant_memberships`
-   `clinic_memberships`
-   `roles`
-   `permissions`
-   `role_permissions`
-   `user_sessions` or `refresh_tokens`
-   `audit_events`

## Clinic configuration

-   `clinic_settings`
-   `clinic_working_hours`
-   `clinic_holidays`
-   `appointment_types`
-   `services`
-   `service_categories`
-   `clinic_service_prices`
-   `dental_chairs` or `clinic_resources`

## Patient

-   `patients`
-   `patient_contacts`
-   `patient_emergency_contacts`
-   `patient_medical_histories`
-   `patient_allergies`
-   `patient_medications`
-   `patient_consents`
-   `patient_merge_events`

## Scheduling

-   `doctor_profiles`
-   `doctor_schedules`
-   `doctor_leaves`
-   `appointments`
-   `appointment_status_history`
-   `appointment_reminders`
-   `waiting_list_entries`

## Clinical

-   `clinical_encounters`
-   `clinical_notes`
-   `clinical_note_amendments`
-   `dental_charts`
-   `dental_chart_entries`
-   `dental_chart_entry_history`
-   `tooth_definitions`
-   `tooth_surfaces`
-   `dental_conditions`
-   `treatment_plans`
-   `treatment_plan_revisions`
-   `treatment_plan_items`
-   `prescriptions`
-   `prescription_items`
-   `clinical_documents`

## Finance

-   `invoices`
-   `invoice_items`
-   `payments`
-   `payment_allocations`
-   `refunds`
-   `credit_notes`
-   `expenses`
-   `expense_categories`

## Inventory

-   `inventory_items`
-   `inventory_categories`
-   `suppliers`
-   `purchase_orders`
-   `purchase_order_items`
-   `stock_movements`
-   `inventory_batches`

## Engagement and platform

-   `patient_portal_accounts`
-   `notification_preferences`
-   `notification_templates`
-   `notification_jobs`
-   `notification_delivery_logs`
-   `patient_feedback`
-   `subscriptions`
-   `subscription_plans`
-   `usage_records`
-   `integration_connections`

### Database standards

-   Use UUIDs or another consistent non-guessable public identifier
    strategy.
-   Use foreign keys and database constraints.
-   Add indexes for tenant/clinic scope, patient search, appointment
    date, status, and common reporting filters.
-   Store timestamps in UTC; render in clinic timezone.
-   Use explicit decimal precision for money.
-   Use soft deletion/archive only where appropriate; do not use it to
    bypass record-retention requirements.
-   Define uniqueness within the correct tenant/clinic scope.
-   Add created/updated timestamps and actor references where useful.
-   Use migrations for every schema change.
-   Avoid destructive migrations without a documented backup and rollout
    plan.
-   Do not store large binary files directly in PostgreSQL; store
    private object-storage references and metadata.

------------------------------------------------------------------------

# 14. API design standards

Use versioned REST APIs, for example `/api/v1/...`.

Suggested resource groups:

-   `/api/v1/auth`
-   `/api/v1/tenants`
-   `/api/v1/clinics`
-   `/api/v1/branches`
-   `/api/v1/users`
-   `/api/v1/roles`
-   `/api/v1/patients`
-   `/api/v1/appointments`
-   `/api/v1/doctors`
-   `/api/v1/encounters`
-   `/api/v1/dental-charts`
-   `/api/v1/treatment-plans`
-   `/api/v1/prescriptions`
-   `/api/v1/documents`
-   `/api/v1/services`
-   `/api/v1/invoices`
-   `/api/v1/payments`
-   `/api/v1/inventory`
-   `/api/v1/reports`
-   `/api/v1/notifications`
-   `/api/v1/patient-portal`

### API conventions

-   Use Pydantic request and response schemas.
-   Validate inputs on the backend.
-   Use consistent HTTP status codes.
-   Return a consistent error structure with a safe message and
    machine-readable code.
-   Paginate list endpoints.
-   Support validated filters and sorting.
-   Use idempotency for payment and other retry-sensitive operations.
-   Use transactions for multi-record business operations.
-   Avoid exposing internal database models directly.
-   Do not return sensitive fields unless the caller is authorized.
-   Generate and maintain OpenAPI documentation.
-   Add request IDs/correlation IDs for tracing.
-   Apply rate limits to authentication and public endpoints.

Example response structure:

``` json
{
  "data": {},
  "meta": {
    "request_id": "request-id"
  }
}
```

Example validation error:

``` json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Please correct the highlighted fields.",
    "details": []
  },
  "meta": {
    "request_id": "request-id"
  }
}
```

The exact response envelope may follow existing repository conventions,
but it must be consistent across the API.

------------------------------------------------------------------------

# 15. Frontend application structure

Suggested navigation:

## Clinic

-   Dashboard
-   Patients
-   Appointments
-   Doctors & Staff

## Dental operations

-   Clinical Visits
-   Dental Chart
-   Treatment Plans
-   Prescriptions
-   X-rays & Documents

## Business management

-   Billing & Payments
-   Inventory
-   Suppliers
-   Communication
-   Reports & Analytics

## Administration

-   Branch Management
-   Roles & Permissions
-   Clinic Settings
-   Subscription
-   Integrations

### Important frontend expectations

-   Build reusable page layouts and components.
-   Use route-level permission checks for user experience, backed by API
    authorization.
-   Use server-state caching and invalidation to avoid duplicate API
    calls.
-   Avoid stale patient/appointment data after mutations.
-   Provide loading, empty, error, and success states.
-   Confirm destructive or financially significant actions.
-   Use optimistic updates only where safe.
-   Prevent duplicate form submissions.
-   Preserve form input when recoverable API errors occur.
-   Provide clear validation messages.
-   Use accessible labels and keyboard navigation.
-   Avoid excessive modal nesting.
-   Use responsive tables or card layouts on smaller screens.
-   Do not put business logic only in React.

### Required screens by module

At minimum, design and implement: - List page. - Detail page. -
Create/edit form. - Relevant history/timeline. - Filters and search. -
Empty state. - Loading state. - Error state. - Permission-denied state
where relevant.

------------------------------------------------------------------------

# 16. Security, privacy and compliance

DentoBee will process sensitive personal and health-related information.
Security and privacy are release requirements, not optional
enhancements.

Implement and review:

-   TLS/HTTPS in production.
-   Secure password hashing.
-   Strong session/token management.
-   Role-based and tenant-scoped authorization.
-   Private object storage.
-   Short-lived signed file URLs.
-   Upload validation and malware scanning where available.
-   Rate limiting and abuse protection.
-   CSRF protection where cookie-based authentication is used.
-   Input validation and output encoding.
-   SQL injection protection through parameterized ORM queries.
-   Secure CORS configuration.
-   Secret management outside source control.
-   Database backups and restore testing.
-   Audit logging for sensitive actions.
-   Data minimization and retention policies.
-   Patient consent and communication preferences.
-   Secure exports and access logging.
-   Incident response and breach-handling procedures.
-   Dependency and vulnerability scanning.

The product owner must obtain appropriate legal and professional review
for applicable Indian privacy, health-record, professional, tax, and
electronic-record requirements before production launch. Do not claim
regulatory compliance merely because these technical controls exist.

------------------------------------------------------------------------

# 17. Non-functional requirements

## Performance

-   Use pagination for large lists.
-   Add appropriate database indexes.
-   Avoid N+1 database queries.
-   Use background jobs for slow exports, reminders, and file
    processing.
-   Optimize images and frontend bundles.
-   Set measurable performance targets after establishing expected
    clinic size and infrastructure.

## Reliability

-   Use database transactions for critical workflows.
-   Make retryable jobs idempotent.
-   Handle provider outages gracefully.
-   Provide health and readiness endpoints.
-   Add structured logs and error monitoring.
-   Test backup restoration.

## Scalability

-   Support multiple tenants and branches.
-   Keep business logic modular.
-   Avoid coupling modules through circular imports.
-   Use background processing for asynchronous work.
-   Design file storage independently from application servers.

## Accessibility and usability

-   Keyboard-accessible controls.
-   Visible focus indicators.
-   Sufficient color contrast.
-   Descriptive form labels and validation.
-   Do not rely on color alone for clinical chart states or status.
-   Responsive layouts.

## Localization

-   Store timezone and currency per clinic.
-   Support configurable date and time formats.
-   Keep user-facing strings ready for localization.
-   Consider English first, with future support for Indian languages.

------------------------------------------------------------------------

# 18. Testing strategy

Every phase must include tests.

## Backend tests

-   Unit tests for business logic.
-   API integration tests.
-   Authentication and authorization tests.
-   Tenant-isolation tests.
-   Database constraint and migration tests.
-   Appointment conflict/concurrency tests.
-   Financial calculation tests.
-   File-upload security tests.
-   Idempotency tests for payments and notifications.

## Frontend tests

-   Component tests for critical reusable components.
-   Form validation tests.
-   Route and permission tests.
-   API error/loading/empty state tests.
-   Critical workflow tests.
-   Responsive layout checks.

## End-to-end tests

At minimum, automate these journeys:

1.  Clinic owner registers and configures a clinic.
2.  Owner invites a dentist and receptionist.
3.  Receptionist registers a patient.
4.  Receptionist books an appointment.
5.  Dentist opens the appointment and creates an encounter.
6.  Dentist records dental chart findings.
7.  Dentist creates a treatment plan.
8.  Dentist finalizes a prescription.
9.  Billing staff creates an invoice and records partial payment.
10. Patient profile shows the complete permitted history.
11. A user from another tenant cannot access any of these records.
12. An unauthorized role cannot edit finalized clinical or financial
    records.

Use synthetic test patients only. Never use real patient data in
automated tests or development seed data.

------------------------------------------------------------------------

# 19. Development workflow and phase gates

For every phase, the AI coding agent must follow this sequence:

1.  **Inspect:** Read relevant source files and understand current
    implementation.
2.  **Plan:** List backend, frontend, database, and test changes.
3.  **Design:** Define data models, API contracts, permission rules, and
    UI states.
4.  **Implement backend:** Models, migrations, schemas, services,
    endpoints, authorization.
5.  **Test backend:** Unit and integration tests.
6.  **Implement frontend:** Screens, reusable components, API
    integration, validation, permissions.
7.  **Test frontend:** Component and workflow tests.
8.  **Verify:** Run formatting, linting, type checks, migrations, and
    tests.
9.  **Document:** Update API docs, setup notes, and implementation
    checklist.
10. **Report:** Summarize completed work, evidence, limitations, and
    next phase.

### Definition of Done

A feature is done only when:

-   The user journey works end to end.
-   Data persists in the database.
-   Backend validation and authorization are enforced.
-   Tenant/clinic boundaries are tested.
-   UI loading, empty, success, and error states exist.
-   No core action is a placeholder.
-   Automated tests pass.
-   No secrets or real patient data are committed.
-   Relevant documentation is updated.
-   The product owner can manually verify the feature using documented
    steps.

### Phase gate

Do not begin a later phase if the current phase has unresolved critical
security, data-integrity, migration, or workflow defects. Lower-priority
issues may be documented and scheduled with product-owner approval.

------------------------------------------------------------------------

# 20. Initial implementation checklist

Use this checklist as the master delivery tracker. Update it as work is
completed.

## Phase 0 --- Foundation

-   [ ] Repository assessment and architecture notes
-   [ ] Backend project structure
-   [ ] Frontend project structure
-   [ ] PostgreSQL connection and migration setup
-   [ ] Tenant, clinic, user and membership models
-   [ ] Authentication and session lifecycle
-   [ ] RBAC and permission enforcement
-   [ ] Tenant-isolation tests
-   [ ] Audit event foundation
-   [ ] DentoBee design system and app shell
-   [ ] Local development documentation

## Phase 1 --- Clinic operations MVP

-   [ ] Clinic onboarding and settings
-   [ ] Staff invitations and management
-   [ ] Doctor profiles and schedules
-   [ ] Patient registration and search
-   [ ] Patient profile and history
-   [ ] Medical and dental history
-   [ ] Appointment calendar and list
-   [ ] Availability and conflict prevention
-   [ ] Check-in and appointment lifecycle
-   [ ] Operational dashboard
-   [ ] Phase 1 end-to-end tests

## Phase 2 --- Dental clinical workflows

-   [ ] Clinical encounters
-   [ ] Clinical notes and amendments
-   [ ] Adult odontogram
-   [ ] Primary dentition chart
-   [ ] Tooth and surface findings
-   [ ] Chart history
-   [ ] Treatment catalogue
-   [ ] Treatment plans and revisions
-   [ ] Patient approval tracking
-   [ ] Prescription catalogue and workflow
-   [ ] Prescription PDF
-   [ ] Clinical document/image uploads
-   [ ] Clinical workflow tests and dental professional review

## Phase 3 --- Finance and operations

-   [ ] Invoice management
-   [ ] Invoice PDF
-   [ ] Payment recording
-   [ ] Partial payments and allocations
-   [ ] Receipts
-   [ ] Refund and cancellation workflow
-   [ ] Financial reports
-   [ ] Inventory catalogue
-   [ ] Suppliers and purchase orders
-   [ ] Stock movement and alerts
-   [ ] Finance/inventory tests

## Phase 4 --- Patient engagement

-   [ ] Patient portal authentication
-   [ ] Patient portal profile and records
-   [ ] Online appointment booking
-   [ ] Notification preferences and consent
-   [ ] Notification job framework
-   [ ] Email/SMS provider integration as selected
-   [ ] WhatsApp Business integration
-   [ ] Delivery logs and retry handling
-   [ ] Patient feedback

## Phase 5 --- Advanced clinic management

-   [ ] Multi-branch setup
-   [ ] Branch-specific access and settings
-   [ ] Resource/chair scheduling
-   [ ] Advanced analytics
-   [ ] Bulk patient import
-   [ ] Secure exports
-   [ ] Subscription plans and usage limits
-   [ ] Platform administration

## Phase 6 --- AI and integrations

-   [ ] AI receptionist
-   [ ] Voice-to-text note drafting
-   [ ] Human-reviewed AI note structuring
-   [ ] AI administrative assistant
-   [ ] AI governance and tenant controls
-   [ ] Selected third-party integrations

------------------------------------------------------------------------

# 21. Decisions to confirm before production implementation

The AI agent should inspect the repository and recommend defaults, but
the product owner should confirm these decisions before they become
difficult to change:

1.  Tenant model: one tenant per clinic organization, with multiple
    branches under it, is the recommended default.
2.  Initial patient-number and invoice-number formats.
3.  Whether a patient can be shared across branches by default or only
    with explicit permission.
4.  Initial dental numbering system: FDI recommended, with future
    configurability.
5.  Which tooth conditions and surface mappings dental professionals
    approve.
6.  Whether online patient portal is included in the first public
    release.
7.  Which payment gateway and WhatsApp provider will be used.
8.  Initial subscription plans, usage limits, and billing provider.
9.  Production hosting, region, backup, and retention requirements.
10. Legal review of consent, privacy, retention, and applicable
    healthcare requirements.

Do not block foundational development on every future integration
decision. Use provider interfaces and configuration so integrations can
be added later.

------------------------------------------------------------------------

# 22. First task for the AI coding agent

Start with **Phase 0 only**.

Before writing code:

1.  Inspect the existing repository and report the current architecture.
2.  Identify what already exists and what is missing.
3.  Propose a target folder structure for FastAPI and React.
4.  Propose the initial tenant, clinic, user, membership, role, and
    permission schema.
5.  Explain the authentication/session strategy.
6.  List the first migrations, API endpoints, frontend shell components,
    and tests.
7.  Identify risks or existing code that must be preserved.

Then implement Phase 0 in small, reviewable steps. Do not begin Phase 1
until Phase 0 acceptance criteria are met and reported.

------------------------------------------------------------------------

**End of DentoBee Product Requirements & AI Development Specification**
