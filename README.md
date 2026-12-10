# DentoBee

DentoBee uses a React/Vite frontend in `frontend/` and a Java 21 Spring Boot API in `backend/`. PostgreSQL stores clinic data. The initial schema treats a tenant as a clinic organization and each clinic as a location within that organization.

## Local development

Install Java 21, Maven, Node.js, npm, and PostgreSQL. Run these PowerShell commands from the project root. Add the PostgreSQL `bin` directory to your PATH or call its executables by full path.

```powershell
createdb -h localhost -U postgres dentobee
psql -h localhost -U postgres -d dentobee -v ON_ERROR_STOP=1 -f backend/db/V001__foundation.sql
psql -h localhost -U postgres -d dentobee -v ON_ERROR_STOP=1 -f backend/db/V002__clinic_operations.sql
psql -h localhost -U postgres -d dentobee -v ON_ERROR_STOP=1 -f backend/db/V003__account_recovery.sql
```

Apply unapplied migrations once in version order. Each migration runs in a transaction and rolls back on failure. Version 2 uses the PostgreSQL `btree_gist` extension.

Start the API in one terminal. Enter the password for your local PostgreSQL user when prompted.

```powershell
$dbCredential = Get-Credential -UserName postgres -Message 'Enter your local PostgreSQL password'
$env:DENTOBEE_DB_PASSWORD = $dbCredential.GetNetworkCredential().Password
mvn -f backend/pom.xml spring-boot:run
```

Start the UI in a second terminal.

```powershell
cd frontend
npm ci
npm run dev
```

Open http://localhost:5173 and choose **Set up your clinic** to create an owner account, or **Log in** to use an existing account. Vite proxies `/api` to the API at port 8080. Use `DENTOBEE_DB_URL` and `DENTOBEE_DB_USER` to override the local database connection defaults.

Run `mvn -f backend/pom.xml package` from the root to build the API and `npm run build` from `frontend/` to build the UI.

## Clinic operations

The workspace supports clinic setup and location switching, staff invitations, patient records and consent, appointment scheduling, a waitlist, an internal reminder queue, and the operational dashboard. Patients are scoped to a clinic location. Patient numbers start with `PT` by default and advance within each location. An owner can change the prefix in Clinic settings. Staff invitations expire after two days and can be shared by link or through an email draft.

Sign-in uses a server-side session and an HttpOnly SameSite cookie with a 30-minute idle timeout. API writes require a same-origin custom header. Set `DENTOBEE_SECURE_COOKIE=true` when serving the app over HTTPS. The current local app keeps sessions in memory. Clinical and billing metrics depend on the later clinical and finance modules.

To enable invitation delivery, set `DENTOBEE_PUBLIC_URL` to the web origin staff will use, `DENTOBEE_MAIL_FROM` to the sending address, and Spring Boot SMTP settings such as `SPRING_MAIL_HOST`, `SPRING_MAIL_PORT`, `SPRING_MAIL_USERNAME`, and `SPRING_MAIL_PASSWORD`. Configure SMTP authentication and TLS according to the provider. The **Send invitation** button appears when the backend has the sender and public URL configured.

The same SMTP settings enable **Forgot password**. Links expire after 30 minutes and can be used once. Completing a reset invalidates the account's existing sessions.

To enable **Continue with Google**, create a Google OAuth Web application client. Include `http://localhost:5173/api/v1/auth/google/callback` as an authorized redirect URI for local testing. Set `DENTOBEE_GOOGLE_CLIENT_ID`, `DENTOBEE_GOOGLE_CLIENT_SECRET`, and `DENTOBEE_PUBLIC_URL` on the Java backend. For a published app, register the same callback path on its HTTPS origin. A new Google account creates an owner account after clinic setup. Staff join using their clinic invitation. Existing password accounts continue to use email and password.

## Smoke tests

Run the API and UI against a disposable development database. The smoke tests persist synthetic test clinics and patients.

```powershell
node backend/tests/clinic-smoke.cjs
node backend/tests/recovery-smoke.cjs
cd frontend
npm test
```

The browser test uses local Chrome by default. Use `DENTOBEE_TEST_BROWSER` for another Chromium executable. Override the test URLs with `DENTOBEE_TEST_API` and `DENTOBEE_TEST_WEB` as needed.

The recovery test starts the packaged Java API on port 8092 and captures its mail locally. Set `DENTOBEE_DB_PASSWORD` and the connection settings for the disposable database before running it. The test checks the Google authorization redirect using test configuration.

## Homepage images

The supplied `DOC/icon.jpeg` is used as the DentoBee logo and favicon. The original photography assets were generated using the built-in image generator and compressed for the web in `frontend/public/images/`.

| Asset | Generation prompt |
|---|---|
| `clinic-hero.jpg` | Wide editorial campaign photography of a sophisticated modern dental clinic, female South Asian dentist in teal scrubs smiling as she talks to a colleague by a dental chair, subjects central, daylight, pale oak and warm ivory, premium healthcare brand, subtle navy teal golden yellow tones inspired by DentoBee, no text no graphics |
| `patient-reception.jpg` | Editorial photograph of a dental receptionist welcoming a patient at a pale oak desk with desktop computer, modern clinic, warm ivory and teal, natural candid daylight, landscape, no text or graphics |
| `dental-team.jpg` | Landscape editorial photograph of two dental practitioners in teal and navy scrubs reviewing a tablet in a bright dental clinic, natural light, pale oak and cream details, no text or graphics |
