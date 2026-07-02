# Backend Foundation ABC Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Implement the LabelOps Studio backend contract for Admin, Annotator, and Reviewer/Quality workflows.

**Architecture:** Express routes validate external input with Zod, delegate all business logic to services, and use Prisma for SQLite persistence. Task status transitions are centralized in `backend/src/services/task-workflow.service.ts`, while `backend/src/index.ts` only starts the HTTP server and `backend/src/app.ts` exposes the testable Express app.

**Tech Stack:** Node.js 20, Express, TypeScript strict mode, Prisma SQLite, Zod, Vitest, Supertest.

---

### Task 1: Shared Backend Foundation

**Files:**
- Create: `backend/package.json`
- Create: `backend/tsconfig.json`
- Create: `backend/vitest.config.ts`
- Create: `backend/src/app.ts`
- Create: `backend/src/index.ts`
- Create: `backend/src/db.ts`
- Create: `backend/src/middleware/error-handler.ts`
- Create: `backend/src/middleware/role-guard.ts`
- Create: `backend/tests/setup.ts`

- [ ] Write tests first in `backend/tests/` that import `app` from `backend/src/app.ts`.
- [ ] Run `cd backend && npm test` and confirm tests fail because implementation files are missing.
- [ ] Implement shared files with no route-specific business logic.
- [ ] Run `cd backend && npm test` after route tasks are integrated.

### Task 2: Admin / Data Backend

**Files:**
- Create: `backend/src/schemas/dataset.schema.ts`
- Create: `backend/src/schemas/task.schema.ts`
- Create: `backend/src/services/dataset.service.ts`
- Create: `backend/src/services/task.service.ts`
- Create: `backend/src/services/task-workflow.service.ts`
- Create: `backend/src/routers/datasets.ts`
- Create: `backend/src/routers/tasks.ts`
- Test: `backend/tests/test-import.ts`
- Test: `backend/tests/test-tasks.ts`

- [ ] Cover dataset CRUD, JSONL import, task list, task detail, latest ordering, and status workflow contracts.
- [ ] Implement only Admin/Data files and call `task-workflow.service.ts` for status updates.

### Task 3: Annotator Backend

**Files:**
- Create: `backend/src/schemas/annotation.schema.ts`
- Create: `backend/src/services/annotation.service.ts`
- Create: `backend/src/routers/annotations.ts`
- Test: `backend/tests/test-annotation.ts`

- [ ] Cover header-derived annotator identity, body `annotator` ignore behavior, allowed roles, missing session, and invalid status handling.
- [ ] Implement annotation service by calling `annotateTask()` only.

### Task 4: Reviewer / Quality Backend

**Files:**
- Create: `backend/src/schemas/review.schema.ts`
- Create: `backend/src/services/review.service.ts`
- Create: `backend/src/services/stats.service.ts`
- Create: `backend/src/services/export.service.ts`
- Create: `backend/src/routers/reviews.ts`
- Create: `backend/src/routers/stats.ts`
- Create: `backend/src/routers/exports.ts`
- Test: `backend/tests/test-review.ts`
- Test: `backend/tests/test-export.ts`

- [ ] Cover decision-to-status mapping, header-derived reviewer identity, stats formulas, export headers, export latest semantics, and empty export.
- [ ] Keep DB queries in services, not routers.

### Task 5: Integration And Verification

**Files:**
- Modify: `backend/src/app.ts`
- Modify: `backend/src/index.ts`
- Verify: `backend/prisma/schema.prisma`

- [ ] Register all routers under the exact contract routes.
- [ ] Run `cd backend && npm install`.
- [ ] Run `cd backend && npx prisma generate`.
- [ ] Run `cd backend && npm test`.
- [ ] Run `cd backend && npm run build`.
- [ ] Note Docker/frontend verification limits if `frontend/` is absent.

### Self-Review

- Spec coverage: routes, roles, errors, status machine, import, stats, export, and latest ordering are assigned to concrete tests and files.
- Placeholder scan: no implementation placeholder remains in this plan.
- Type consistency: task statuses, review decisions, scores, and response shapes match `specs/schemas/domain.types.ts`.
