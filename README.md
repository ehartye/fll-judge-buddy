# FLL Judge Buddy — 2026–2027 BIOGLOW™

A fast, high-contrast, offline-friendly companion web application built for **FIRST® LEGO® League Challenge** volunteer judges during the **2026–2027 FIRST® CANOPY™ / BIOGLOW™** season.

Designed for bright gym and classroom judging tables across laptops, tablets, and phones—with zero external font CDNs or backend dependencies.

---

## Live Tournament Features

- **Continuous Drift-Free Judging Session Timer (`30 + 10 min`)**: Runs continuously across all 7 official Challenge phases (*Team Welcome 2m*, *IP Presentation 5m*, *IP Q&A 5m*, *RD Explanation 5m*, *RD Q&A 5m*, *Final Share & Feedback 8m*, *Deliberation & Rubrics 10m*) using wall-clock deadlines—automatically rolling from each phase into the next, staying running across manual phase jumps, and persisting across browser reloads (`fll-judge-buddy:timer:v1`). Includes `<= 60s` amber warnings, optional soft chime on phase transitions (off by default), `00:00` hold at the end of Deliberation, and two-step session reset protection.
- **Official 2026–2027 Seed Questions & Verbal Feedback Stems**: All 39 verbatim questions from the *BIOGLOW™ Judging Session Script & Questions*, color-coded by area (**Core Values**, **Innovation Project**, **Robot Design**), filterable by phase (with 1-tap timer sync), strand, or search text, with per-team **Asked** tracking and official positive/constructive verbal feedback stems.
- **Interactive 20-Row Rubrics & Dual-Weight Core Values Tracker**: Full Innovation Project (10 rows) and Robot Design (10 rows) rubrics with verbatim `Beginning / Developing / Accomplished / Exceeds` descriptors, explicit `CV ×2` indicators on the 5+5 dual-weight Core Values rows, inline required comments when `4 (Exceeds)` is selected, live partial subtotals (`{pts} / 40 pts · {scoredCount} / 10 scored`), feedback prompts, and optional award nominations (*Breakthrough*, *Rising All-Star*, *Motivate*).
- **Local Multi-Team Note Taker & Clean Exports**: Autosaves notes, rubric scores, awards, and asked questions to browser `localStorage` (`fll-judge-buddy:v1`) across reloads. Supports multiple teams in a room, safe two-step delete guards, and one-click `.md`, `.txt`, and `.json` file downloads.
- **Season Reference & Cited Sources**: Summarizes Champion's Rank (`25% × 4`), Robot Game Gracious Professionalism® scoring, BIOGLOW™ Project Sparks, Future Edition (3–8) context, and links to every official FIRST® PDF (see [`SOURCES.md`](./SOURCES.md)).

---

## Local Development & Verification

Requires **Node.js 24+** (or LTS 20+) and npm.

```bash
npm ci               # Install dependencies
npm run dev          # Start Vite dev server
npm run typecheck    # Run strict TypeScript check (tsc --noEmit)
npm test             # Run Vitest unit & integration suite
npm run build        # Build production bundle to dist/ (base: /fll-judge-buddy/)
npm run preview      # Preview production build locally
npm run test:e2e     # Run Playwright end-to-end suite across viewports
```

---

## Claude Artifact Deployment

The app is also published as a Claude artifact, where it runs inside the artifact sandbox and uses the platform runtime (`window.claude.use`) instead of any API key or backend.

```bash
npm run build:artifact   # Build with relative asset paths to dist-artifact/
```

Publish every file in `dist-artifact/` to the artifact. It declares four capabilities:

- **`sample`**: powers **Draft feedback with Claude** in the Note Taker. It drafts the *Great job* / *Think about* written feedback from the judge's own notes and selected rubric levels. Nothing goes into the notes until the judge presses **Use**, and rubric scores are never changed. The panel is hidden outside the artifact runtime and when Claude access is not granted.
- **`db` + `user`**: save each judge's teams to their Claude account under `data/users/<their id>/`, a path only that judge can read. Notes follow them to any device where they are signed in. Each team is one document; a deleted team leaves a tombstone so a stale copy on another device can't bring it back. Nothing is written until the first confirmed read, and the newer copy of each team wins when merging. Notes saved in the browser before signing in are uploaded on first connect. Browser `localStorage` stays the immediate save and offline copy.
- **`downloads`**: saves the `.md` / `.txt` / `.json` exports, because `<a download>` is blocked in the sandbox. When saving is unavailable, the buttons switch to clipboard **Copy**.

All platform access lives in `src/platform/claudeRuntime.ts`. Outside the artifact (local dev, GitHub Pages, tests) every capability resolves as absent and the app behaves exactly as before.

---

## Season Research & Citations

Every rubric descriptor, timing phase, scoring rule, and sample question is traced to official 2026–2027 *FIRST®* LEGO® League materials documented in [`SOURCES.md`](./SOURCES.md).

---

## License

MIT License — see [`LICENSE`](./LICENSE) (`Copyright (c) 2026 Eric Hartye`).
