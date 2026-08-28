import type {
  AssignmentOutput,
  Day,
  ProjectInput,
  Shortfall,
} from "../../../server/src/scheduler/types.js";

const ALL_DAYS: Day[] = [0, 1, 2, 3, 4];

/** Buckets assignments by day. Every weekday key is present (empty array when no work). */
export function groupByDay(
  assignments: AssignmentOutput[]
): Map<Day, AssignmentOutput[]> {
  const map = new Map<Day, AssignmentOutput[]>();
  for (const day of ALL_DAYS) map.set(day, []);
  for (const a of assignments) {
    const bucket = map.get(a.day);
    if (bucket) bucket.push(a);
    else map.set(a.day, [a]);
  }
  return map;
}

/** Sum of assignment costs, in dollars. */
export function dayCost(assignments: AssignmentOutput[]): number {
  return assignments.reduce((sum, a) => sum + a.cost, 0);
}

/** "all" returns the input unchanged; otherwise narrows to one project. */
export function filterByProject(
  assignments: AssignmentOutput[],
  projectId: string | "all"
): AssignmentOutput[] {
  if (projectId === "all") return assignments;
  return assignments.filter((a) => a.projectId === projectId);
}

/** Index a list into a Record by a derived string key (last write wins). */
export function indexBy<T>(
  items: T[],
  key: (t: T) => string
): Record<string, T> {
  const out: Record<string, T> = {};
  for (const item of items) out[key(item)] = item;
  return out;
}

export interface Coverage {
  met: boolean;
  missing: Shortfall[];
}

/** Per-project coverage: met iff the project has no shortfalls. */
export function projectCoverage(
  projects: ProjectInput[],
  shortfalls: Shortfall[]
): Record<string, Coverage> {
  const out: Record<string, Coverage> = {};
  for (const p of projects) {
    const missing = shortfalls.filter((s) => s.projectId === p.projectId);
    out[p.projectId] = { met: missing.length === 0, missing };
  }
  return out;
}
