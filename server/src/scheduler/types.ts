// Shared contract between the scheduler, the tRPC API, and the client.
// The client imports these with `import type` only (same reach-through pattern
// as AppRouter), so nothing here may export runtime values besides constants.
// Frozen during parallel work — changes require a coordinated cross-track commit.

export const TRADES = ["plumber", "electrician", "painter"] as const;
export type Trade = (typeof TRADES)[number];

export type Classification = "Journeyman" | "Apprentice";

/** 0 = Monday .. 4 = Friday */
export type Day = 0 | 1 | 2 | 3 | 4;

export const WEEK_DAYS: Day[] = [0, 1, 2, 3, 4];

export interface WorkerInput {
  workerId: string;
  name: string;
  /** lowercase-normalized (raw data mixes "Plumber" and "plumber") */
  trade: Trade;
  classification: Classification;
  /** dollars per hour */
  hourlyRate: number;
}

export interface ProjectInput {
  projectId: string;
  projectName: string;
  /** trade-agnostic; one journeyman-hour counts toward this AND the trade demand */
  journeymanHoursPerWeek: number;
  /** absent trade = 0 hours required */
  tradeHours: Partial<Record<Trade, number>>;
}

export interface SchedulerConfig {
  /** paid minutes cap per worker per day (commute included) */
  maxDayMinutes: number;
  /** "stagger" spreads workers' start days across the week; "pack" fills Mon-first */
  layout: "stagger" | "pack";
}

export const DEFAULT_CONFIG: SchedulerConfig = {
  maxDayMinutes: 480,
  layout: "stagger",
};

export interface SchedulerInput {
  workers: WorkerInput[];
  projects: ProjectInput[];
  /**
   * key `${workerId}|${projectId}` -> ONE-WAY minutes.
   * The scheduler doubles this (round trip) when computing paid commute time.
   */
  travelMinutes: Record<string, number>;
  config: SchedulerConfig;
  /** defaults to [0,1,2,3,4]; recalculation passes the remaining days only */
  days?: Day[];
}

export interface AssignmentOutput {
  day: Day;
  workerId: string;
  projectId: string;
  trade: Trade;
  isJourneyman: boolean;
  /** productive minutes on site (integer) */
  workMinutes: number;
  /** paid commute minutes = 2 x one-way (integer) */
  commuteMinutes: number;
  /** workMinutes + commuteMinutes, <= config.maxDayMinutes */
  paidMinutes: number;
  /** portion of workMinutes credited to the journeyman requirement (0 for apprentices) */
  journeymanMinutes: number;
  /** hourlyRate * paidMinutes / 60, dollars */
  cost: number;
}

export interface Shortfall {
  projectId: string;
  kind: "trade" | "journeyman";
  /** present iff kind === "trade" */
  trade?: Trade;
  missingMinutes: number;
}

export interface ScheduleResult {
  assignments: AssignmentOutput[];
  /** empty => feasible */
  shortfalls: Shortfall[];
  totalCost: number;
  feasible: boolean;
}

/** The view model every schedule query returns. Date-free: no superjson is installed. */
export interface ScheduleView {
  id: string;
  /** ISO string, serialized server-side */
  createdAt: string;
  totalCost: number;
  feasible: boolean;
  assignments: AssignmentOutput[];
  shortfalls: Shortfall[];
  /** lookup table for rendering cards */
  workers: WorkerInput[];
  /** filter options + coverage denominators */
  projects: ProjectInput[];
}
