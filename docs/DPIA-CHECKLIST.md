# Empower18 DPIA and pilot privacy checklist

**Status: incomplete working checklist; not a completed DPIA or legal determination.** No named controller, safeguarding owner or privacy reviewer has been provided. Every item below remains open until an accountable organisation records evidence and approval.

| Area | Current evidence | Required decision/evidence | Accountable owner | Status |
|---|---|---|---|---|
| Controller and purposes | Technical product scope in `SAFEGUARDING-AND-PRIVACY.md` | Name controller(s), confirm purposes and lawful basis for each data category | Responsible organisation — unassigned | Open |
| Young people and age policy | Onboarding accepts age bands `16–17`, `18+`, and `Prefer not to say` | Confirm audience/age approach, transparency, best-interests review and Children’s Code assessment | Safeguarding lead — unassigned | Open |
| Data inventory | Draft inventory in `SAFEGUARDING-AND-PRIVACY.md` | Confirm all fields, providers, storage locations, access roles, transfers and subprocessors | Privacy lead — unassigned | Open |
| Necessity and minimisation | Location uses district; structured CV and optional profile fields exist | Validate each field and remove anything not necessary | Product and privacy owners — unassigned | Open |
| Data subject requests | Authenticated app-managed export; CI run [#63](https://github.com/Anas300113/Empower18/actions/runs/48968315509) passes A/B export completeness and schema-coverage tests on disposable PostgreSQL | Validate the signed-in browser download; define correction/deletion, identity verification, response ownership and backup retention; review exclusions and production database behavior | Privacy lead — unassigned | Partial |
| Retention and deletion | No approved retention schedule; no end-to-end account deletion | Define periods and exceptions, backup expiry, audit treatment, request confirmation and test evidence | Controller and privacy lead — unassigned | Open |
| Security and access | CI run [#62](https://github.com/Anas300113/Empower18/actions/runs/48966457123) passes two-user profile/application/task and CV/pathway isolation on disposable PostgreSQL with a test auth schema | Verify current production Supabase RLS using Security Advisor and compare `pg_policies`; review support/admin access and credentials | Security owner — unassigned | Partial |
| Safeguarding and incidents | Staff-mediated support requests exist; no named escalation owner is recorded | Approve reporting, abuse handling, incident response, out-of-hours escalation and rollback exercise | Safeguarding lead — unassigned | Open |
| Vendors and transfers | Supabase/Vercel integration code exists; deployed account configuration is not verified here | Confirm agreements, subprocessors, regions, international transfers, logs and retention from actual service accounts | Controller/technical owner — unassigned | Open |
| Monitoring and analytics | No approved error-monitoring or analytics provider configured | Select privacy-scrubbed monitoring, redaction, retention, access and consent decisions; test no secrets/CV content are captured | Security/privacy owner — unassigned | Open |
| Content sources | Repository records source governance; Workopia permission is pending | Confirm terms and republishing permissions or remove affected records; verify catalogue quality | Source owner — unassigned | Open |
| Accessibility and transparency | Automated public-route Axe checks exist | Conduct human review with young people and assistive technology; approve teen-readable notice and consent/participation arrangements | Accessibility/safeguarding owners — unassigned | Partial |
| Deployment and operations | `/api/health` route and CI workflow exist | Verify live health, previews, required checks, backups, uptime/zero-catalogue alert delivery and recovery | Technical owner — unassigned | Partial |

## Required approval record

Before a pilot, the responsible organisation must attach or link the completed DPIA, approved privacy notice, retention schedule, data-request and deletion procedure, safeguarding and incident-response routes, processor review, source permission evidence, accessibility assessment and deployment/rollback evidence. Record the approver, role, date, document version and any conditions. A passing local test suite is not approval.

## Current implementation scope and exclusions

The authenticated export covers application-managed profile, student-profile, saved opportunity, application/task/event, CV, pathway-plan, mentoring-request, notification and preference records, plus limited resume file metadata. It does not include authentication-provider records, operational logs, backups or resume binary contents. No account deletion, external analytics, error-monitoring provider, email/push delivery or pilot-consent capture is enabled by this checklist.
