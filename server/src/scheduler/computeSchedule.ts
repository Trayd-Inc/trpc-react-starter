// Pure, deterministic greedy scheduler. No I/O, no clock, no randomness.
//
// All internal arithmetic is INTEGER MINUTES; hours/dollars only at boundaries.
//
// Documented residual suboptimalities (accepted for v1):
//  - Greedy slot contention: a cheap worker's 5 day-slots can be consumed by
//    one project even when splitting them across projects would be cheaper.
//  - Phase A commits journeyman placements before Phase B costs are known, so
//    a journeyman may be "spent" on a project where an apprentice + a nearer
//    journeyman elsewhere would have been cheaper overall.
//  - No partial-day top-up: a worker's short final record is not merged onto
//    an existing day at another project (one record = one day).
// The function is a pure SchedulerInput -> ScheduleResult mapping, so an ILP
// (e.g. min-cost assignment over worker-day x project variables) can be
// swapped in behind the same signature without touching callers.

import type {
  AssignmentOutput,
  Day,
  ProjectInput,
  ScheduleResult,
  SchedulerInput,
  Shortfall,
  Trade,
  WorkerInput,
} from "./types.js";
import { TRADES, WEEK_DAYS } from "./types.js";

interface DayRecord {
  workerId: string;
  projectId: string;
  /** productive minutes */
  work: number;
  /** minutes credited to the journeyman requirement */
  journeymanMin: number;
}

/** Lexicographic tuple comparison (numbers and strings). */
function tupleLess(a: (number | string)[], b: (number | string)[]): boolean {
  for (let i = 0; i < a.length; i++) {
    if (a[i] < b[i]) return true;
    if (a[i] > b[i]) return false;
  }
  return false;
}

function roundCents(x: number): number {
  return Math.round(x * 100) / 100;
}

export function computeSchedule(input: SchedulerInput): ScheduleResult {
  const { config } = input;
  const maxDay = config.maxDayMinutes;
  const days: Day[] = input.days ?? [...WEEK_DAYS];
  const slotsPerWorker = days.length;

  const workers: WorkerInput[] = [...input.workers].sort((a, b) =>
    a.workerId < b.workerId ? -1 : a.workerId > b.workerId ? 1 : 0,
  );
  const projects: ProjectInput[] = [...input.projects].sort((a, b) =>
    a.projectId < b.projectId ? -1 : a.projectId > b.projectId ? 1 : 0,
  );

  const oneWay = (w: WorkerInput, p: ProjectInput): number =>
    input.travelMinutes[`${w.workerId}|${p.projectId}`] ?? 0;
  /** productive minutes available in one day at this project (commute is paid, inside the cap) */
  const prodMin = (w: WorkerInput, p: ProjectInput): number => maxDay - 2 * oneWay(w, p);

  // Remaining demand, integer minutes.
  const jRem = new Map<string, number>();
  const tradeRem = new Map<string, Record<Trade, number>>();
  for (const p of projects) {
    jRem.set(p.projectId, Math.round(p.journeymanHoursPerWeek * 60));
    const rec = {} as Record<Trade, number>;
    for (const t of TRADES) rec[t] = Math.round((p.tradeHours[t] ?? 0) * 60);
    tradeRem.set(p.projectId, rec);
  }

  const slotsLeft = new Map<string, number>();
  for (const w of workers) slotsLeft.set(w.workerId, slotsPerWorker);

  const records: DayRecord[] = [];

  // ---- Phase A: journeyman demand -----------------------------------------
  const jStuck = new Set<string>();
  for (;;) {
    let best: { w: WorkerInput; p: ProjectInput; tuple: (number | string)[] } | null = null;
    const projectsWithCandidate = new Set<string>();

    for (const w of workers) {
      if (w.classification !== "Journeyman") continue;
      if ((slotsLeft.get(w.workerId) ?? 0) <= 0) continue;
      for (const p of projects) {
        if (jStuck.has(p.projectId)) continue;
        if ((jRem.get(p.projectId) ?? 0) <= 0) continue;
        const prod = prodMin(w, p);
        if (prod <= 0) continue;
        projectsWithCandidate.add(p.projectId);
        const tRem = tradeRem.get(p.projectId)![w.trade];
        const tuple: (number | string)[] = [
          tRem > 0 ? 0 : 1,
          (w.hourlyRate * maxDay) / prod,
          w.workerId,
          p.projectId,
        ];
        if (best === null || tupleLess(tuple, best.tuple)) best = { w, p, tuple };
      }
    }

    // Projects with journeyman demand left but no candidate are stuck
    // (demand stays, becomes a shortfall); do NOT zero jRem.
    for (const p of projects) {
      const rem = jRem.get(p.projectId) ?? 0;
      if (rem > 0 && !jStuck.has(p.projectId) && !projectsWithCandidate.has(p.projectId)) {
        jStuck.add(p.projectId);
      }
    }

    if (best === null) break;

    const { w, p } = best;
    const prod = prodMin(w, p);
    const jr = jRem.get(p.projectId)!;
    const rec = tradeRem.get(p.projectId)!;
    const tr = rec[w.trade] ?? 0;
    const work = Math.min(prod, Math.max(jr, tr));
    const jCredit = Math.min(work, jr);
    records.push({ workerId: w.workerId, projectId: p.projectId, work, journeymanMin: jCredit });
    jRem.set(p.projectId, jr - jCredit);
    rec[w.trade] = tr - Math.min(work, tr);
    slotsLeft.set(w.workerId, slotsLeft.get(w.workerId)! - 1);
  }

  // ---- Phase B: remaining trade demand, global greedy ---------------------
  for (;;) {
    let best: { w: WorkerInput; p: ProjectInput; work: number; tuple: (number | string)[] } | null =
      null;

    for (const w of workers) {
      if ((slotsLeft.get(w.workerId) ?? 0) <= 0) continue;
      for (const p of projects) {
        const tr = tradeRem.get(p.projectId)![w.trade];
        if (tr <= 0) continue;
        const prod = prodMin(w, p);
        if (prod <= 0) continue;
        const work = Math.min(prod, tr);
        const commute = 2 * oneWay(w, p);
        // Unified $/productive-minute metric (paid minutes per productive minute).
        const tuple: (number | string)[] = [
          (w.hourlyRate * (work + commute)) / work,
          w.workerId,
          p.projectId,
        ];
        if (best === null || tupleLess(tuple, best.tuple)) best = { w, p, work, tuple };
      }
    }

    if (best === null) break;

    const { w, p, work } = best;
    const jr = jRem.get(p.projectId)!;
    // Opportunistic journeyman credit.
    const jCredit = w.classification === "Journeyman" ? Math.min(work, jr) : 0;
    records.push({ workerId: w.workerId, projectId: p.projectId, work, journeymanMin: jCredit });
    const rec = tradeRem.get(p.projectId)!;
    rec[w.trade] = rec[w.trade] - work;
    jRem.set(p.projectId, jr - jCredit);
    slotsLeft.set(w.workerId, slotsLeft.get(w.workerId)! - 1);
  }

  // ---- Layout: place each worker's day-records onto concrete days ---------
  const workerById = new Map(workers.map((w) => [w.workerId, w]));
  const byWorker = new Map<string, DayRecord[]>();
  for (const r of records) {
    const list = byWorker.get(r.workerId);
    if (list) list.push(r);
    else byWorker.set(r.workerId, [r]);
  }
  const workerIdsWithRecords = [...byWorker.keys()].sort();

  const assignments: AssignmentOutput[] = [];
  workerIdsWithRecords.forEach((workerId, workerIndex) => {
    const w = workerById.get(workerId)!;
    const recs = byWorker.get(workerId)!;
    recs.sort((a, b) => {
      if (a.projectId !== b.projectId) return a.projectId < b.projectId ? -1 : 1;
      return b.work - a.work;
    });
    const offset = config.layout === "stagger" ? workerIndex % days.length : 0;
    recs.forEach((r, i) => {
      const day = days[(offset + i) % days.length];
      const project = projects.find((p) => p.projectId === r.projectId)!;
      const commuteMinutes = 2 * oneWay(w, project);
      const paidMinutes = r.work + commuteMinutes;
      assignments.push({
        day,
        workerId: w.workerId,
        projectId: r.projectId,
        trade: w.trade,
        isJourneyman: w.classification === "Journeyman",
        workMinutes: r.work,
        commuteMinutes,
        paidMinutes,
        journeymanMinutes: r.journeymanMin,
        cost: roundCents((w.hourlyRate * paidMinutes) / 60),
      });
    });
  });

  assignments.sort((a, b) => {
    if (a.day !== b.day) return a.day - b.day;
    if (a.workerId !== b.workerId) return a.workerId < b.workerId ? -1 : 1;
    return a.projectId < b.projectId ? -1 : a.projectId > b.projectId ? 1 : 0;
  });

  // ---- Shortfalls ----------------------------------------------------------
  const shortfalls: Shortfall[] = [];
  for (const p of projects) {
    const rec = tradeRem.get(p.projectId)!;
    for (const t of TRADES) {
      if (rec[t] > 0) {
        shortfalls.push({ projectId: p.projectId, kind: "trade", trade: t, missingMinutes: rec[t] });
      }
    }
    const jr = jRem.get(p.projectId)!;
    if (jr > 0) {
      shortfalls.push({ projectId: p.projectId, kind: "journeyman", missingMinutes: jr });
    }
  }

  const totalCost = roundCents(assignments.reduce((sum, a) => sum + a.cost, 0));

  return {
    assignments,
    shortfalls,
    totalCost,
    feasible: shortfalls.length === 0,
  };
}
