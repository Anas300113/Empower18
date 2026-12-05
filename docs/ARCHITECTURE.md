# Empower18 architecture

## System shape

Empower18 is a React 19 and TypeScript client served by an Express/tRPC application. Drizzle ORM talks to PostgreSQL, with Supabase Auth providing the identity UUID used by application tables. Vercel and GitHub Actions are the intended deployment and scheduled-workflow surfaces. The browser receives only explicitly selected public configuration; database URLs, connector credentials and AI credentials remain server-side.

```text
Browser
  ├─ React routes and TanStack Query
  └─ Supabase Auth browser client
        │ authenticated request
        ▼
Express + tRPC
  ├─ protected student procedures
  ├─ protected administrator procedures
  ├─ Drizzle data-access modules
  ├─ opportunity connectors and maintenance endpoints
  └─ server-only environment values
        │
        ▼
PostgreSQL / Supabase
  ├─ profiles and student_profiles
  ├─ opportunities, sources and verification history
  ├─ saved opportunities and application tracker
  ├─ cv_documents (student-owned structured documents)
  ├─ curated_resources (career, learning and support content)
  ├─ pathway_plans (student-owned route plans)
  ├─ mentoring_requests (staff-reviewed, no direct messaging)
  ├─ notifications and outbox tables
  └─ RLS policies using auth.uid()
```

## Access control

The client route gates improve navigation but are not authorization. Every student mutation uses `studentProcedure`, which requires the server context to include a student role. Every admin mutation uses `adminProcedure`. Data-access functions additionally constrain rows by `userId` for student-owned content. PostgreSQL RLS is the second boundary for Supabase-authenticated requests.

The CV table follows the same model. `cv_documents.user_id` references `auth.users.id`, its migration enables RLS and creates `cv_documents_owner_policy`, and its server queries include both the row ID and authenticated user ID. A missing row is returned as not found rather than exposing another student’s document.

## CV vertical slice

`shared/cv.ts` is the source of truth for the validated content shape. It holds contact details, profile, education, qualifications, skills, experience, projects, volunteering, leadership, achievements and interests. Entry IDs allow browser-side reordering without trusting display position. The server validates the same Zod schema on create and update.

`server/db/cv.ts` contains ownership-scoped list, read, create, update and delete operations. `server/routers/cv.ts` exposes those operations through tRPC. `client/src/pages/CvBuilder.tsx` loads a student’s documents, supports multiple versions, autosaves after a short idle period, allows manual save and deletion, and renders a print-specific A4 view. The browser’s system print flow is used for “Save as PDF”; the server never receives a copy of the exported file.

## Data lifecycle assumptions

Student CV content is private application data. It is not included in public opportunity responses, employer responses, mentor responses or admin list responses. The product should add explicit retention and export/deletion procedures before pilot launch. The current code does not claim that retention or legal compliance has been approved.

Curated resources are published only through administrator procedures and retain both an official URL and a source URL for review. Pathway plans are private to the student. Mentoring requests are short, staff-mediated requests with pending, approved, declined and withdrawn states; they are not a chat channel and do not authorise an unsupervised meeting. A safeguarding lead and organisational approval are still required before an approved request can result in contact or an event.

## Operational boundaries

Opportunity ingestion is preserved as the existing connector and maintenance workflow. A source record is not equivalent to a live verified listing: publication requires source, evidence, eligibility and review data. External APIs, scheduled jobs, email providers, AI providers and partner approvals remain configuration or governance gates and must be recorded as such.
