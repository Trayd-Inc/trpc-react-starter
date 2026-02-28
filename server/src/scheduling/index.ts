import type {
  WorkerWithTravel,
  ProjectWithTravel,
  WorkerAssignment,
  ProjectSchedule,
  RawAssignment,
  WeeklySchedule,
} from "./types.js";
import { buildSlots } from "./slots.js";
import { assignWorkers } from "./assign.js";
import { travelMinutes, TRAVEL_COST_PER_MIN, WORK_DAYS_PER_WEEK } from "./helpers.js";

export type { WeeklySchedule, ProjectSchedule, WorkerAssignment, UnmetRequirement } from "./types.js";

/**
 * Groups raw worker-slot assignments into a per-project schedule.
 *
 * Every project in the input list is represented in the output, even if it
 * received no workers (its `workers` array will be empty).
 *
 * @param assignments - Raw worker-slot pairs produced by `assignWorkers`.
 * @param projects - The full list of projects used to guarantee complete output coverage.
 * 
 * @returns One `ProjectSchedule` per project, each containing its assigned workers.
 */
function buildProjectSchedules(
  assignments: RawAssignment[],
  projects: ProjectWithTravel[]
): ProjectSchedule[] {
  const byProject = new Map<string, WorkerAssignment[]>(
    projects.map((p) => [p.projectId, []])
  );

  for (const { worker, slot } of assignments) {
    const laborCost = worker.hourlyRate * slot.hoursPerWorker;
    const travelCost =
      travelMinutes(worker, slot.project.projectId) *
      2 * WORK_DAYS_PER_WEEK * TRAVEL_COST_PER_MIN;

    byProject.get(slot.project.projectId)?.push({
      workerId: worker.workerId,
      workerName: worker.name,
      trade: slot.trade,
      classification: worker.classification,
      hoursPerWeek: slot.hoursPerWorker,
      laborCost,
      travelCost,
      totalCost: laborCost + travelCost,
    });
  }

  return projects.map((p) => {
    const workers = byProject.get(p.projectId) ?? [];
    return {
      projectId: p.projectId,
      projectName: p.projectName,
      workers,
      totalCost: workers.reduce((sum, w) => sum + w.totalCost, 0),
    };
  });
}

/**
 * Produces a weekly schedule that assigns each worker to at most one project.
 *
 * Orchestrates the three scheduling steps:
 * 1. `buildSlots` — derives the set of (project, trade) slots to fill.
 * 2. `assignWorkers` — greedily fills slots by minimizing total cost.
 * 3. `buildProjectSchedules` — shapes the raw assignments into a per-project view.
 *
 * @param workers - All available workers, each with their travel times included.
 * @param projects - All projects, each with their trade hour demands included.
 * 
 * @returns A `WeeklySchedule` containing one `ProjectSchedule` per project and
 *          a list of any trade demands that could not be fully staffed.
 */
export function schedule(
  workers: WorkerWithTravel[],
  projects: ProjectWithTravel[]
): WeeklySchedule {
  const slots = buildSlots(projects);
  const { assignments, unmet } = assignWorkers(slots, workers);
  const projectSchedules = buildProjectSchedules(assignments, projects);

  return { projects: projectSchedules, unmet };
}
