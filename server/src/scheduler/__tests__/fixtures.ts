// Test fixtures: synthetic SchedulerInput builders + the seeded n20 dataset
// loaded straight from JSON (no database, no Prisma).

import { readFileSync } from "node:fs";
import type {
  Classification,
  Day,
  ProjectInput,
  SchedulerConfig,
  SchedulerInput,
  Trade,
  WorkerInput,
} from "../types.js";
import { DEFAULT_CONFIG } from "../types.js";
import { normalizeTrade } from "../normalize.js";

export function worker(overrides: Partial<WorkerInput> & { workerId: string }): WorkerInput {
  return {
    name: overrides.workerId,
    trade: "plumber",
    classification: "Apprentice",
    hourlyRate: 30,
    ...overrides,
  };
}

export function project(overrides: Partial<ProjectInput> & { projectId: string }): ProjectInput {
  return {
    projectName: overrides.projectId,
    journeymanHoursPerWeek: 0,
    tradeHours: {},
    ...overrides,
  };
}

export function travelKey(workerId: string, projectId: string): string {
  return `${workerId}|${projectId}`;
}

export function makeInput(opts: {
  workers: WorkerInput[];
  projects: ProjectInput[];
  /** `${workerId}|${projectId}` -> one-way minutes; missing pairs default to 0 */
  travelMinutes?: Record<string, number>;
  config?: SchedulerConfig;
  days?: Day[];
}): SchedulerInput {
  return {
    workers: opts.workers,
    projects: opts.projects,
    travelMinutes: opts.travelMinutes ?? {},
    config: opts.config ?? DEFAULT_CONFIG,
    ...(opts.days ? { days: opts.days } : {}),
  };
}

interface RawN20 {
  workers: {
    worker_id: string;
    name: string;
    trade: string;
    classification: string;
    hourly_rate: number;
  }[];
  projects: {
    project_id: string;
    project_name: string;
    required_journeyman_hours_per_week: number;
    total_weekly_hours_needed: Record<string, number>;
    travel_times_min: Record<string, number>;
  }[];
}

/** The seeded 20-worker dataset, normalized in code (lowercase trades, "W|P" travel map). */
export function loadN20(): SchedulerInput {
  const raw = JSON.parse(
    readFileSync(new URL("../../../prisma/data/n20.json", import.meta.url), "utf8"),
  ) as RawN20;

  const workers: WorkerInput[] = raw.workers.map((w) => ({
    workerId: w.worker_id,
    name: w.name,
    trade: normalizeTrade(w.trade),
    classification: w.classification as Classification,
    hourlyRate: w.hourly_rate,
  }));

  const travelMinutes: Record<string, number> = {};
  const projects: ProjectInput[] = raw.projects.map((p) => {
    const tradeHours: Partial<Record<Trade, number>> = {};
    for (const [t, hours] of Object.entries(p.total_weekly_hours_needed)) {
      tradeHours[normalizeTrade(t)] = hours;
    }
    for (const [workerId, minutes] of Object.entries(p.travel_times_min)) {
      travelMinutes[travelKey(workerId, p.project_id)] = minutes;
    }
    return {
      projectId: p.project_id,
      projectName: p.project_name,
      journeymanHoursPerWeek: p.required_journeyman_hours_per_week,
      tradeHours,
    };
  });

  return { workers, projects, travelMinutes, config: DEFAULT_CONFIG };
}
