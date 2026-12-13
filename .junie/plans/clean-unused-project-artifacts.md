---
sessionId: session-261213-190712-1t60
---

# Requirements

### Goal
Remove confirmed unused starter artifacts and dead backend code without changing dashboard behavior or risking persisted user data.

### Scope
- Remove `frontend/src/App.css`, which is not imported, and unreferenced starter assets: `frontend/src/assets/hero.png`, `react.svg`, `vite.svg`, and `frontend/public/icons.svg`.
- Remove the unused `getActiveProxyRequests` export and its unused import from the backend routes.
- Clean up the generic frontend template README and correct the root README’s stale claim that the backend depends on `better-sqlite3`; update the HTML document title from `frontend` to the product name.
- Keep `frontend/public/favicon.svg`, active dashboard styles/utilities, and all declared dependencies; the import/script scan found no confirmed unused dependencies.

### Out of Scope
- Do not drop the legacy `peakOllamaCpuPct` SQLite column in this cleanup. It is not consumed by application code, but changing persisted schemas should be handled with an explicit migration and compatibility decision.
- No UI, telemetry, API, or dependency behavior changes.

# Technical Design

### Current Implementation
- The frontend starts in `frontend/src/main.tsx`, which imports `index.css` and `App.tsx`; the dashboard uses components through `frontend/src/components/index.ts`. The starter `App.css` is not imported, and the listed graphics have no project references. `index.html` still links to the used favicon.
- The backend entry point in `backend/src/server.ts` wires `routes.ts` and `telemetryEngine.ts`. `getActiveProxyRequests()` is defined in `backend/src/telemetryEngine.ts` and imported but never called in `backend/src/routes.ts`; compiling with `--noUnusedLocals` currently reports that import.
- `backend/src/db.ts` contains the unused `peakOllamaCpuPct` schema/write field. The root README also incorrectly attributes the SQLite requirement to `better-sqlite3`; the backend uses Node’s built-in `node:sqlite`.

### Proposed Changes
- Delete only the unreferenced frontend starter stylesheet/assets, keeping `index.css`, all referenced code, and `favicon.svg` intact.
- Remove the unused getter and its import; retain the active proxy-request counter logic used by telemetry sampling and request accounting.
- Remove or replace the generic frontend template README with a pointer to the root project documentation, correct the root SQLite prerequisite wording, and set a product-specific page title.
- Leave dependency manifests and the persisted SQLite column unchanged; no unused package was confirmed, and database-column removal is deferred to avoid unreviewed compatibility changes.

# Validation

### Checks
- Run the frontend lint and production build; confirm there are no references to deleted assets and `App.css` remains unused before deletion. The current lint baseline has one React effect warning and no errors.
- Run the backend TypeScript check with `noUnusedLocals` enabled and the backend build; confirm the unused getter/import diagnostic is gone.
- Review the documentation changes for consistency with the actual `node:sqlite` implementation and verify the referenced favicon and active dashboard styles remain present.
- No existing automated test files were found during the repository scan; do not introduce behavior changes as part of this cleanup.

# Delivery Steps

### ✓ Step 1: Remove unreferenced frontend starter artifacts
The frontend no longer contains disconnected Vite starter CSS or unreferenced demo graphics.
- Delete `frontend/src/App.css` and the unused files `frontend/src/assets/hero.png`, `frontend/src/assets/react.svg`, `frontend/src/assets/vite.svg`, and `frontend/public/icons.svg`.
- Keep `frontend/src/index.css` and `frontend/public/favicon.svg`, which are connected to the active app.
- Run the frontend lint and production build, and confirm there are no remaining references to the deleted assets.

### ✓ Step 2: Remove the unused backend getter
The backend no longer declares or imports the unused proxy-request getter.
- Remove `getActiveProxyRequests()` from `backend/src/telemetryEngine.ts` and remove its unused import from `backend/src/routes.ts`.
- Preserve the module’s active request counter operations used by proxy handling and telemetry sampling.
- Run the backend TypeScript check with `noUnusedLocals` and its build to verify the diagnostic is cleared without changing runtime behavior.

### ✓ Step 3: Clean up stale template documentation and metadata
Project documentation and page metadata no longer carry misleading starter-template details.
- Replace or remove the generic Vite boilerplate in `frontend/README.md`, using the root README as the project documentation source.
- Correct the root `README.md` prerequisite text to describe the built-in `node:sqlite` dependency rather than `better-sqlite3`.
- Change the placeholder title in `frontend/index.html` to a product-specific title and review the edited references for consistency.
- Leave the legacy `peakOllamaCpuPct` database column in place pending an explicit SQLite migration decision.