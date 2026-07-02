# Frontend Backend Integration Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Move the existing LabelOps Studio frontend into this project and connect all role workflows to the real Express backend.

**Architecture:** Keep pages free of direct `fetch` calls and route all HTTP through `src/api/labelopsApi.ts`. Keep business aggregation, snapshot refresh, and backend response mapping in `src/services/labelopsService.ts`; `App.tsx` owns async loading/error/reload and passes stable callbacks into role views.

**Tech Stack:** Vite, React 19, TypeScript, plain CSS, Vitest, Testing Library, Express backend on `/api`.

---

### Task 1: Migrate Frontend Source

**Files:**
- Create directory: `frontend/`
- Copy from `C:\Users\lxcyo\Documents\Codex\2026-06-29\wo-g`: `src/`, `package.json`, `package-lock.json`, `index.html`, `tsconfig*.json`, `vite.config.ts`, `README.md`

- [x] Copy only source/config files, not `node_modules`, `dist`, `outputs`, or `work`.
- [x] Run `cd frontend && npm test -- --run` to establish baseline.

### Task 2: Contract-Correct API Layer

**Files:**
- Modify: `frontend/src/api/labelopsApi.ts`
- Modify: `frontend/src/types/domain.ts`
- Test: `frontend/src/services/labelopsService.test.ts`

- [x] Add credential handling for `X-User-Role` and `X-Username`.
- [x] Map backend `GET /tasks` paginated response to frontend task arrays.
- [x] Map `POST /annotations` and `POST /reviews` wrapped responses to created records plus updated task status.
- [x] Add dataset create/delete/import/stats methods needed by admin flows.

### Task 3: Async Service And App

**Files:**
- Modify: `frontend/src/services/labelopsService.ts`
- Modify: `frontend/src/App.tsx`
- Modify: `frontend/src/App.test.tsx`

- [x] Preserve mock service for tests/fallback.
- [x] Add `createHttpLabelOpsService`.
- [x] Let `App` load snapshot asynchronously with loading/error/retry.
- [x] Refresh snapshot after annotation, review, dataset create/delete, JSONL import.

### Task 4: Role Interaction Wiring

**Files:**
- Modify: `frontend/src/components/AdminViews.tsx`
- Modify: `frontend/src/components/AnnotatorViews.tsx`
- Modify: `frontend/src/components/ReviewerViews.tsx`

- [x] Make admin create dataset, import JSONL, delete dataset, and export JSONL call service methods.
- [x] Make annotator/reviewer submit handlers await service calls.
- [x] Keep role navigation, filtering, pagination, and queues working.

### Task 5: Verification

**Commands:**
- `cd frontend && npm test -- --run`
- `cd frontend && npm run build`
- `cd backend && npm test`
- `cd backend && npm run build`
- Browser smoke against `http://127.0.0.1:5174/` with backend on `http://localhost:3000`

### Self-Review

- Spec coverage: API layer, service boundary, async app, annotation/review refresh, export, and admin data operations are covered.
- Placeholder scan: no TBD/TODO placeholders.
- Type consistency: frontend types are aligned to backend response shapes through API/service mapping.
