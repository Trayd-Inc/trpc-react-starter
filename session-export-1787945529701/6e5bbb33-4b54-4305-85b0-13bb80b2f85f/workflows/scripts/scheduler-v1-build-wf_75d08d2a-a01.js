export const meta = {
  name: 'scheduler-v1-build',
  description: 'Build backend scheduler and frontend calendar in parallel',
  phases: [
    { title: 'Build', detail: 'Track A backend + Track B frontend in parallel' },
  ],
}

const RESULT = {
  type: 'object',
  properties: {
    summary: { type: 'string' },
    filesChanged: { type: 'array', items: { type: 'string' } },
    typecheckPassed: { type: 'boolean' },
    testsPassed: { type: 'boolean' },
    testSummary: { type: 'string' },
    notes: { type: 'string' },
  },
  required: ['summary', 'filesChanged', 'typecheckPassed', 'testsPassed', 'testSummary'],
}

phase('Build')

const TRACK_A = `You are the BACKEND agent (Track A) building a construction workforce scheduler in /Users/stephan/Documents/github/trpc-react-starter. A frontend agent works CONCURRENTLY in the same working tree on client/ files. HARD RULES: touch ONLY server/src/scheduler/** and server/src/routers/schedule.ts. Do NOT edit server/src/scheduler/types.ts (frozen contract), any client/ file, any package.json, prisma/schema.prisma, vitest configs, or run npm install / prisma commands. Do not commit. No new dependencies.

## Context
- Server: Express + tRPC v11 + Prisma 5 (client already generated) + SQLite, ESM ("type":"module", imports use .js suffixes like "../trpc.js"). tRPC context = { prisma } (see server/src/trpc.ts).
- Frozen contract: read server/src/scheduler/types.ts FIRST — it defines Trade, Day, WorkerInput, ProjectInput, SchedulerConfig, DEFAULT_CONFIG, SchedulerInput, AssignmentOutput, Shortfall, ScheduleResult, ScheduleView, WEEK_DAYS.
- Seeded Raw Prisma models (relation-free; see server/prisma/schema.prisma): RawWorker {workerId, name, trade CAPITALIZED e.g. "Plumber", classification "Journeyman"|"Apprentice", hourlyRate}, RawProject {projectId, projectName, requiredJourneymanHoursPerWeek}, RawProjectTradeHours {projectId, trade LOWERCASE, weeklyHours}, RawTravelTime {projectId, workerId, minutes ONE-WAY}, plus domain models Schedule {id cuid, createdAt, totalCost, feasible, shortfallsJson String default "[]", parentId?, fromDay?} and Assignment {id, scheduleId, day Int, workerId, projectId, trade, isJourneyman, hoursWorked, hoursPaid, journeymanHours, cost} (relation Schedule.assignments, onDelete Cascade).
- Dataset n20 at server/prisma/data/n20.json: 20 workers (plumber 0 journeymen/7 apprentices, electrician 5 J/2 A, painter 2 J/4 A), 5 projects P001-P005 with per-trade weekly hours (lowercase keys) totaling 336h + trade-agnostic journeyman hours totaling 80h, dense travel_times_min (one-way minutes 4-100).

## Domain rules (fixed, user-confirmed)
- Week = Mon-Fri (Day 0-4). Per day a worker works at most ONE project, at most 480 paid minutes. Partial days allowed.
- Commute: paid, INSIDE the cap, ROUND TRIP: commuteMin(w,p) = 2 * oneWayMinutes. paidMinutes = workMinutes + commuteMinutes <= 480. Commute never counts toward project requirements. cost = hourlyRate * paidMinutes / 60.
- Requirements per project: per-trade productive hours H[p][t] (workers of that trade only) AND trade-agnostic journeyman hours J[p]; ONE journeyman-minute counts toward BOTH simultaneously.
- Objective: minimize total cost; meet demands EXACTLY (no overshoot — trim final partial day). Infeasible input => best-effort schedule + shortfalls, NEVER throw.
- All internal arithmetic in INTEGER MINUTES (demand = hours*60). Convert to hours/dollars only at boundaries.

## Task A1 — server/src/scheduler/computeSchedule.ts
Pure, deterministic, no I/O, no Date.now, no randomness. Implement exactly this greedy:

prodMin(w,p) = 480 - 2*oneWay(w,p); exclude pairs with prodMin <= 0. slotsLeft[w] starts at input.days?.length ?? 5.

Phase A (journeyman demand):
  loop: candidates = {(w,p): w journeyman, slotsLeft[w]>0, prodMin(w,p)>0, jRem[p]>0, p not jStuck}
    if no candidate for any p with jRem>0: mark those p jStuck (do NOT zero jRem); exit loop when no candidates at all
    pick min by tuple (tradeRem[p][trade(w)]>0 ? 0 : 1, rate*480/prodMin, workerId, projectId)
    work = min(prodMin, max(jRem[p], tradeRem[p][trade(w)] ?? 0))
    record day-record {w, p, work, journeymanMin: min(work, jRem[p])}
    jRem[p] -= min(work, jRem[p]); tradeRem[p][trade(w)] -= min(work, tradeRem[p][trade(w)] ?? 0); slotsLeft[w]--

Phase B (remaining trade demand, global greedy):
  loop: candidates = {(w,p): slotsLeft[w]>0, prodMin>0, tradeRem[p][trade(w)]>0}
    for each candidate work = min(prodMin, tradeRem[p][trade(w)])
    pick min by (rate*(work+commuteMin)/work, workerId, projectId)  // unified $/productive-minute metric
    jCredit = w journeyman ? min(work, jRem[p]) : 0                 // opportunistic journeyman credit
    record {w, p, work, journeymanMin: jCredit}; tradeRem -= work; jRem[p] -= jCredit; slotsLeft[w]--
    exit when no candidates remain

Layout: days = input.days ?? [0,1,2,3,4]. Group day-records per worker, sort records deterministically (workerId, projectId, work desc), assign each worker's records onto days[] sequentially; with config.layout "stagger", offset each worker's start index by (workerIndex % days.length) (workerIndex = index in a workerId-sorted list); "pack" = no offset. One record = one Assignment on one day.
Shortfalls: every remaining positive tradeRem => {projectId, kind:"trade", trade, missingMinutes}; every remaining jRem>0 => {projectId, kind:"journeyman", missingMinutes}. feasible = shortfalls.length===0. totalCost = sum of assignment costs (round each cost to cents: Math.round(x*100)/100).
Add a short comment noting documented residual suboptimalities (greedy slot contention, Phase A commits before Phase B costs known, no partial-day top-up) and the ILP swap-in path.

## Task A2 — server/src/scheduler/__tests__/scheduler.test.ts + fixtures.ts
Vitest (import {describe,it,expect} from "vitest" — no globals). NO database, NO Prisma in tests. fixtures.ts: small synthetic SchedulerInput builders + an n20 fixture loaded via fs.readFileSync(new URL("../../../prisma/data/n20.json", import.meta.url)) and normalized in code (lowercase trades, build travelMinutes map "W|P"). Tests (all must pass):
1. meets trade requirements exactly on a minimal input (integer-exact sum of workMinutes per project+trade, no overshoot, feasible true)
2. commute inside 8h: paid = worked + commute; cost uses paidMinutes
3. commute doubling: 30-min one-way => commuteMinutes 60, workMinutes 420 on a full day
4. journeyman double-count: one journeyman satisfies trade AND journeyman demand with the same minutes; journeymanMinutes recorded
5. cross-trade journeyman: J demand met by electrician journeymen when plumber trade has zero journeymen; plumber trade demand met by apprentices
6. pure-J overshoot allowed: trade demand 0 but J>0 => journeyman assigned, no invented trade shortfall
7. doubled commute >= 480 (one-way >= 240) excludes pair for that project; same worker still usable at a nearer project
8. infeasible demand: best-effort + shortfalls, sum(missingMinutes) === demand - delivered, never throws
9. zero-demand project gets no assignments
10. invariants on n20: <= 1 project per worker-day, <= 5 days/worker, every paidMinutes <= 480, all trades lowercase, workMinutes >= 1
11. n20 is feasible; total delivered productive minutes === 336*60; journeyman credited minutes >= 80*60; totalCost matches an inline snapshot (toMatchInlineSnapshot — run once to fill)
12. determinism: two runs on n20 deep-equal
13. partial final day trims exactly (demand not divisible by prodMin => exactly one partial assignment carrying the remainder)
14. add normalizeTrade tests: lowercases "Plumber", throws on unknown trade
15. recalc-shape test: computeSchedule with days=[2,3,4] uses only those day numbers and slotsLeft=3

## Task A3 — server/src/scheduler/normalize.ts + real router
normalize.ts: export normalizeTrade(raw: string): Trade (toLowerCase, validate against TRADES, throw Error on unknown); export async loadSchedulerInput(prisma, config): Promise<SchedulerInput> — reads the four Raw tables, normalizes trades, builds travelMinutes ("W|P" keys, one-way), tradeHours per project.
Rewrite server/src/routers/schedule.ts (currently a stub — replace bodies, KEEP procedure names generate/latest/get and add recalc):
- generate (mutation, no input): loadSchedulerInput -> computeSchedule -> persist ONE prisma.schedule.create with nested assignments create (minutes->hours: /60; keep floats) -> return ScheduleView (createdAt.toISOString(), shortfalls JSON.parse from what you stored, workers+projects from the loader). 
- latest (query): most recent Schedule (orderBy createdAt desc, include assignments) or null; rebuild AssignmentOutput minutes via Math.round(hours*60); workers/projects re-loaded via loadSchedulerInput.
- get ({id}): same shape, TRPCError NOT_FOUND on miss.
- recalc (mutation, input {scheduleId, fromDay 0-4 int, unavailableWorkerIds string[]}): load base schedule (NOT_FOUND if missing); locked = its assignments with day < fromDay; delivered = locked productive/journeyman minutes summed per project(+trade); build SchedulerInput with demands minus delivered (clamp >= 0), workers minus unavailable, days = [fromDay..4]; computeSchedule; persist new Schedule {parentId: scheduleId, fromDay} whose assignments = locked (as-is) + new; totalCost = sum of both; return ScheduleView.
Do NOT change server/src/routers/index.ts (already merges scheduleRouter) or trpc.ts.

## Gates (run from server/: /Users/stephan/Documents/github/trpc-react-starter/server)
npx tsc --noEmit && npx vitest run — both MUST pass. If the CLIENT package fails somewhere, ignore it (other agent's domain). Iterate until green.

Return (final message, structured): summary, filesChanged, typecheckPassed, testsPassed, testSummary (counts), notes (anything the integrator must know, e.g. the snapshot totalCost value).`

const TRACK_B = `You are the FRONTEND agent (Track B) building the calendar UI for a construction workforce scheduler in /Users/stephan/Documents/github/trpc-react-starter. A backend agent works CONCURRENTLY in the same working tree on server/ files. HARD RULES: touch ONLY client/src/** (except do NOT edit client/src/utils/trpc.ts, client/src/test/setup.ts, client/src/vite-env.d.ts). Do NOT edit any server/ file, any package.json, or vitest configs; no npm install; no new dependencies; do not commit. If client typecheck errors point INTO server/src files, that's the other agent mid-edit — ignore those, verify your own files compile, and retry the full typecheck at the end.

## Context
- Client: Vite 5 + React 18 + Tailwind 3 + @trpc/react-query v11 + @tanstack/react-query 5. Entry client/src/main.tsx (don't edit unless necessary). trpc client at client/src/utils/trpc.ts. Existing App.tsx is a hello-world you will REWRITE. Tailwind is wired; style inline with utility classes. There is a logo at client/src/logo-dark-blue.png you may use in a header.
- The tRPC surface (typed end-to-end via AppRouter reach-import): trpc.schedule.generate.useMutation() (no input), trpc.schedule.latest.useQuery() (returns ScheduleView | null), trpc.schedule.get; the backend agent is ALSO adding trpc.schedule.recalc — do NOT call recalc from App yet (it may not exist while you work).
- Shared contract (READ IT FIRST): server/src/scheduler/types.ts. Import types with the existing reach-through pattern, e.g. import type { ScheduleView, AssignmentOutput, Day, Trade } from "../../../server/src/scheduler/types.js" (adjust ../ depth per file location; type-only imports, never runtime values from server).
- ScheduleView: {id, createdAt ISO string, totalCost, feasible, assignments: AssignmentOutput[], shortfalls: Shortfall[], workers: WorkerInput[], projects: ProjectInput[]}. AssignmentOutput: {day 0-4, workerId, projectId, trade, isJourneyman, workMinutes, commuteMinutes, paidMinutes, journeymanMinutes, cost}. Shortfall: {projectId, kind "trade"|"journeyman", trade?, missingMinutes}. WorkerInput: {workerId, name, trade, classification, hourlyRate}. ProjectInput: {projectId, projectName, journeymanHoursPerWeek, tradeHours: Partial<Record<Trade, number>>}.
- Domain for display: hours = minutes/60 (show 1 decimal when fractional, e.g. "6.5h"); money as $1,234.56; trades lowercase in data, capitalize for display; day 0=Mon..4=Fri; hoursPaid = worked + round-trip commute.

## Tasks (this is a client demo for a startup pitch — make it look clean and professional: light neutral background, white cards, subtle borders/shadows, a header with the logo + "Weekly Schedule" title)
B1: client/src/lib/derive.ts — pure helpers: groupByDay(assignments): Map<Day, AssignmentOutput[]>; dayCost(assignments): number (sum cost); filterByProject(assignments, projectId: string | "all"); indexBy<T>(items: T[], key: (t: T) => string): Record<string, T>; projectCoverage(projects, shortfalls): per project {met: boolean, missing: Shortfall[]}. client/src/lib/format.ts — money(n), hours(minutes), tradeLabel(trade), dayLabel(day) ("Mon".."Fri").
B2: presentational components in client/src/components/ (each takes plain props, NO trpc):
- AssignmentCard: worker name, capitalized trade, "J" badge iff isJourneyman, worked vs paid hours (e.g. "7.0h on site · 8.0h paid"), cost; small project tag when showProject prop set.
- DayColumn: day label, list of AssignmentCards, day cost total, headcount.
- WeekGrid: 5 DayColumns in a responsive grid (grid-cols-5 on desktop), takes pre-filtered assignments + workersById + projectsById.
- ProjectFilter: "All projects" + one pill per project, selected state, onSelect callback.
- CoveragePanel: per project a row/card: project name, per-trade required hours + journeyman required hours, green "Met" state or red chip with missing hours (from shortfalls, minutes -> hours). All requirements met => compact all-green summary.
- GenerateBar: primary "Generate schedule" button (loading state via isPending prop), week total cost (big number), feasible/infeasible chip, createdAt timestamp small.
- DropoutSimulator: PURE component, EXPORTED but NOT rendered anywhere yet (integrator wires it later): props {workers, onRecalc(fromDay: number, workerIds: string[]), isPending}; a worker multi-select (checkboxes or select), a from-day select (Mon-Fri), a "Recalculate" button.
B3: rewrite client/src/App.tsx as the ONLY trpc-aware file: const utils = trpc.useUtils(); latest = trpc.schedule.latest.useQuery(); generate = trpc.schedule.generate.useMutation({onSuccess: () => utils.schedule.latest.invalidate()}) — actually prefer onSuccess: (data) => utils.schedule.latest.setData(undefined, data). Local state projectFilter: "all" | projectId. Empty state (no schedule yet): centered card with logo, one-line pitch ("Generate the cheapest crew schedule for the week"), Generate button. With data: header (logo + title), GenerateBar (regenerate), ProjectFilter, CoveragePanel, WeekGrid (filtered). Error state: render mutation/query error message in a red banner (backend may be mid-build; the UI must not crash).
B4 tests (vitest + @testing-library/react, jsdom preconfigured via client/vitest.config.ts; import {describe,it,expect} from "vitest"): 
- client/src/lib/__tests__/derive.test.ts: groupByDay buckets, dayCost sums, filterByProject "all" identity + narrows, projectCoverage met/unmet.
- client/src/components/__tests__/AssignmentCard.test.tsx: renders name, capitalized trade, hours, cost; J badge iff isJourneyman.
- client/src/components/__tests__/WeekGrid.test.tsx: 5 day columns, assignments land in the right column, day totals rendered.
- client/src/components/__tests__/CoveragePanel.test.tsx: met fixture all green; shortfall fixture shows missing hours.
Build a shared fixture ScheduleView in client/src/test/fixtures.ts (hand-written, ~6 assignments across days, 2 projects, one journeyman) used by tests.

## Gates (run from client/: /Users/stephan/Documents/github/trpc-react-starter/client)
npx vitest run must pass. npx tsc --noEmit must pass with no errors IN client/src FILES (errors pointing into ../server/src are the other agent's — retry once at the end; report if still failing there).

Return (final message, structured): summary, filesChanged, typecheckPassed (for your files), testsPassed, testSummary, notes for the integrator (e.g. how to wire DropoutSimulator).`

const results = await parallel([
  () => agent(TRACK_A, { label: 'track-a:backend', phase: 'Build', schema: RESULT }),
  () => agent(TRACK_B, { label: 'track-b:frontend', phase: 'Build', schema: RESULT }),
])

return { trackA: results[0], trackB: results[1] }