# Empower18 safeguarding and privacy workstream

**Status:** technical draft for adult, organisational and privacy review. This document does not certify legal compliance or claim that safeguarding approval has been obtained.

## Product context

Empower18 is designed for young people aged 16–18 in Warwickshire. The ICO describes the Children’s Code as 15 standards for online services likely to be accessed by children and highlights high privacy by default, data mapping, age considerations, switching off unnecessary geolocation and avoiding nudges that encourage children to provide more data. See the [ICO introduction to the Children’s Code](https://ico.org.uk/for-organisations/uk-gdpr-guidance-and-resources/childrens-information/childrens-code-guidance-and-resources/introduction-to-the-childrens-code/).

The service should therefore be designed on the assumption that careful review is required. Product copy must not turn this technical draft into a claim of compliance.

## Safety constraints for the current release

- Do not expose public student profiles or personal contact details.
- Do not provide unrestricted private messaging between young people and unknown adults.
- Do not arrange unsupervised meetings.
- Do not reveal student CVs, applications or onboarding information to employers, mentors or other students.
- Do not store DBS certificates or unnecessary identity documents.
- Route any future expression of interest through an approved organisation or responsible staff member.
- Start mentoring with approved group events and staff-mediated introductions only.
- Do not describe a mentor as vetted unless the responsible organisation has documented that verification.
- Provide a clear route to a trusted adult and emergency services for immediate danger.

## Data inventory draft

| Data                                           | Purpose                     | Current location                                                 | Access boundary                                           | Review needed                                           |
| ---------------------------------------------- | --------------------------- | ---------------------------------------------------------------- | --------------------------------------------------------- | ------------------------------------------------------- |
| Supabase user ID and authentication metadata   | Account identity            | Supabase Auth and server context                                 | User/session and server                                   | Confirm controller/processor roles and retention        |
| Name, age band, district, interests and routes | Onboarding relevance        | `profiles`, `student_profiles`                                   | Student owner plus server-controlled admin operations     | Confirm minimum necessary fields and age-band wording   |
| Saved opportunities and application tracker    | Student planning            | `saved_opportunities`, `student_applications`, task/event tables | Student owner via server and RLS                          | Confirm retention and export/delete behavior            |
| CV content                                     | Application preparation     | `cv_documents`                                                   | Student owner via server and RLS                          | Confirm retention, export, deletion and backup behavior |
| Opportunity source and verification records    | Content governance          | Opportunity/source/admin tables                                  | Authenticated catalogue and admins according to procedure | Confirm administrator access and audit retention        |
| Notification preferences and delivery history  | User-controlled reminders   | Notification tables                                              | Student owner and server delivery worker                  | Do not enable email without opt-in and provider review  |
| Logs and audit records                         | Security and accountability | Server/platform logs and `admin_audit_logs`                      | Restricted operators                                      | Define retention and access review                      |

The inventory is incomplete until hosting, auth, analytics, email, AI, storage and support providers are confirmed.

## DPIA questions for responsible review

1. What is the lawful basis and controller arrangement for each pilot organisation?
2. What age-assurance approach is proportionate and what happens when age is unknown?
3. What data is strictly necessary to make opportunity filters useful without collecting precise location?
4. How long should profiles, CVs, applications, logs and safeguarding reports be retained?
5. Who can access student data for support, moderation, audit and incident response?
6. What is the process for subject access, correction, export and deletion requests?
7. What happens if a student reports harm, grooming, fraud, discrimination or an unsafe listing?
8. Which organisation owns safeguarding escalation outside office hours?
9. What processor agreements, subprocessor reviews and cross-border transfer checks are required?
10. What accessibility testing with young people and assistive technology users is required before pilot?

## Release controls

Before any pilot launch, obtain named approval for the DPIA, privacy notice, retention schedule, safeguarding policy, incident response route, accessibility review, source terms, email/AI provider configuration and deployment rollback plan. Record approval dates and owners in the pilot-readiness file rather than inferring approval from a passing build.
