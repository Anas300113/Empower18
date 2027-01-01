# Empower18 landing design (v3)

Premium Playbook refinement of the public landing page (`client/src/pages/workspace/Landing.tsx`), applied with the same philosophy to the app shell via `client/src/index.css`.

## Decisions

- Centred hero kept (user-approved) with floating CSS/SVG shapes — bear, chips, circles, star, heart, squiggle — no emoji or symbol glyphs anywhere.
- Real live-app screenshots in `client/public/shots/` replace mock phone frames.
- Transparent bear logo (`client/public/bear-transparent.png`, white removed, trimmed) used in nav, hero, CTA band, favicon and app shell — no white box on light backgrounds.
- Squiggle SVG doodles in the landing header/hero and section headings; CSS polish on the app sidebar (transparent logo background, pill links, soft shadow).
- Lenis smooth scroll (`lenis@1.3.32`) initialised in `client/src/main.tsx`, skipped when the user prefers reduced motion; in-page anchors scroll smoothly with a 72px header offset.
- No pill above the H1. One primary CTA per screen ("Browse verified listings"); secondary actions are quieter.

## Palette mapping

| Token                         | Value                | Use                             |
| ----------------------------- | -------------------- | ------------------------------- |
| `--brand`                     | `#00638E`            | Primary buttons, links, accents |
| `--brand-deep`                | `#004A6B`            | Hover/pressed, footer CTA band  |
| `--brand-mid`                 | `#8CB9CC`            | Squiggles, secondary accents    |
| `--brand-pale`                | `#BFD8E3`            | Soft fills, star doodles        |
| `--navy` / `--text-secondary` | existing repo tokens | Text colours (unchanged)        |

Ink `#141414` and panel `#2B2B2B` remain the near-black pair from the brand palette.

## Guardrails preserved

- No invented catalogue/user numbers — the hero count and "Closing soon" cards come from the live `trpc.opportunities.summary` query with loading/error/empty states.
- No mentoring, AI, cover-letter or application-submission claims. Copy states Empower18 never applies for students and the UCAS builder never submits.
- Guides shown are the three official sources already in the app, each with a review date.
- WCAG AA contrast, visible focus, reduced-motion respected.
