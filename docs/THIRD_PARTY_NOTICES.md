# Third-party notices and reuse record

**Review date:** 4 December 2026

**Current-state update:** 13 December 2026. Written permission to republish Workopia listings remains unconfirmed. The unreferenced snapshot at `data/sources/workopia/listings.json` was removed from the current repository tree. No history rewrite was performed, so earlier public commits may still contain the listing content. Workopia remains disabled; the permission request and audit evidence are retained. This update does not grant or imply republication rights.

This implementation pass did not copy source files from an external repository. The CV builder was implemented as new Empower18 code using the project’s existing React, TypeScript, Lucide, CSS, tRPC and Drizzle patterns. No new external runtime dependency was added.

## Upstream repositories reviewed

| Repository                                                                            | License evidence                                                                                           | Exact module reused | Decision                                                                                                            |
| ------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- | ------------------- | ------------------------------------------------------------------------------------------------------------------- |
| [reactive-resume/reactive-resume](https://github.com/reactive-resume/reactive-resume) | The project’s [official license documentation](https://docs.rxresu.me/legal/license) states MIT licensing. | None                | Used as a research reference for resume schemas, templates and export concepts. No files or copied code were added. |
| [shadcn-ui/ui](https://github.com/shadcn-ui/ui)                                       | The upstream [`LICENSE.md`](https://github.com/shadcn-ui/ui/blob/main/LICENSE.md) is MIT licensed.         | None in this pass   | Existing project UI primitives were retained; no upstream component file was copied for the CV builder.             |
| [xyflow/xyflow](https://github.com/xyflow/xyflow)                                     | Not used in this pass.                                                                                     | None                | Not installed because the current pathway experience does not need a graph.                                         |
| [vercel/ai](https://github.com/vercel/ai)                                             | Not used in this pass.                                                                                     | None                | Not installed because no AI feature was implemented in this slice.                                                  |
| [resend/react-email](https://github.com/resend/react-email)                           | Not used in this pass.                                                                                     | None                | Not installed because email delivery remains a configuration and governance gate.                                   |

## Project dependencies

The application already depends on Radix UI, Lucide React, React, Vite, tRPC, Drizzle, Supabase and other packages listed in `package.json` and locked in `pnpm-lock.yaml`. Those packages remain subject to their own licenses and are not reproduced in this notice. A release process should generate or review a complete dependency-license report before distribution.

## Modification record

- Added new shared CV validation and default-content modules in `shared/cv.ts`.
- Added new private CV data access and tRPC router modules in `server/db/cv.ts` and `server/routers/cv.ts`.
- Added new student editor and preview UI in `client/src/pages/CvBuilder.tsx`.
- Added new CSS and a checked-in PostgreSQL migration with an RLS owner policy.
- No third-party copyright header was removed or altered because no third-party source file was copied.
