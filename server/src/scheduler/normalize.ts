// Normalization of the seeded Raw* tables into the frozen SchedulerInput shape.

import type { PrismaClient } from "@prisma/client";
import type {
  Classification,
  ProjectInput,
  SchedulerConfig,
  SchedulerInput,
  Trade,
  WorkerInput,
} from "./types.js";
import { TRADES } from "./types.js";

/** Lowercase and validate a raw trade string ("Plumber" -> "plumber"). */
export function normalizeTrade(raw: string): Trade {
  const t = raw.toLowerCase();
  if ((TRADES as readonly string[]).includes(t)) return t as Trade;
  throw new Error(`Unknown trade: ${raw}`);
}

function normalizeClassification(raw: string): Classification {
  if (raw === "Journeyman" || raw === "Apprentice") return raw;
  throw new Error(`Unknown classification: ${raw}`);
}

/**
 * Read the four Raw tables and build a SchedulerInput.
 * travelMinutes keys are `${workerId}|${projectId}` -> ONE-WAY minutes.
 */
export async function loadSchedulerInput(
  prisma: PrismaClient,
  config: SchedulerConfig,
): Promise<SchedulerInput> {
  const [rawWorkers, rawProjects, rawTradeHours, rawTravel] = await Promise.all([
    prisma.rawWorker.findMany({ orderBy: { workerId: "asc" } }),
    prisma.rawProject.findMany({ orderBy: { projectId: "asc" } }),
    prisma.rawProjectTradeHours.findMany(),
    prisma.rawTravelTime.findMany(),
  ]);

  const workers: WorkerInput[] = rawWorkers.map((w) => ({
    workerId: w.workerId,
    name: w.name,
    trade: normalizeTrade(w.trade),
    classification: normalizeClassification(w.classification),
    hourlyRate: w.hourlyRate,
  }));

  const tradeHoursByProject = new Map<string, Partial<Record<Trade, number>>>();
  for (const row of rawTradeHours) {
    const rec = tradeHoursByProject.get(row.projectId) ?? {};
    rec[normalizeTrade(row.trade)] = row.weeklyHours;
    tradeHoursByProject.set(row.projectId, rec);
  }

  const projects: ProjectInput[] = rawProjects.map((p) => ({
    projectId: p.projectId,
    projectName: p.projectName,
    journeymanHoursPerWeek: p.requiredJourneymanHoursPerWeek,
    tradeHours: tradeHoursByProject.get(p.projectId) ?? {},
  }));

  const travelMinutes: Record<string, number> = {};
  for (const row of rawTravel) {
    travelMinutes[`${row.workerId}|${row.projectId}`] = row.minutes;
  }

  return { workers, projects, travelMinutes, config };
}
