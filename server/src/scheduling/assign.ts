import type { WorkerWithTravel, Slot, RawAssignment, UnmetRequirement } from "./types.js";
import { costScore } from "./helpers.js";

/**
 * Greedily assigns workers to slots, minimizing total cost (labor + travel).
 *
 * For each slot the algorithm:
 * 1. Filters workers to those matching the required trade who are not yet assigned.
 * 2. Reserves the cheapest journeymen needed to satisfy the project's
 *    `requiredJourneymanHoursPerWeek` minimum before filling remaining seats
 *    with whoever is cheapest overall (journeyman or apprentice).
 * 3. Marks each assigned worker as unavailable for subsequent slots, enforcing
 *    the one-project-per-worker constraint.
 *
 * Any slot that cannot be fully staffed is recorded in `unmet`.
 *
 * @param slots - Ordered list of (project, trade) slots to fill, as produced by `buildSlots`.
 * @param workers - The full pool of available workers with their travel times.
 * 
 * @returns An object containing the list of raw assignments and any unmet requirements.
 */
export function assignWorkers(
  slots: Slot[],
  workers: WorkerWithTravel[]
): { assignments: RawAssignment[]; unmet: UnmetRequirement[] } {
  const assigned = new Set<string>();
  const assignments: RawAssignment[] = [];
  const unmet: UnmetRequirement[] = [];

  // Remaining journeyman-hours still needed per project
  const journeymanNeeded = new Map<string, number>(
    slots.map((s) => [s.project.projectId, s.project.requiredJourneymanHoursPerWeek])
  );

  for (const slot of slots) {
    const { project, trade, workersNeeded, hoursPerWorker } = slot;
    const pid = project.projectId;

    const jStillNeeded = journeymanNeeded.get(pid) ?? 0;
    const jWorkersNeeded = jStillNeeded > 0 ? Math.ceil(jStillNeeded / hoursPerWorker) : 0;

    const eligible = workers.filter(
      (w) => w.trade === trade && !assigned.has(w.workerId)
    );

    const byCost = (a: WorkerWithTravel, b: WorkerWithTravel) =>
      costScore(a, pid, hoursPerWorker) - costScore(b, pid, hoursPerWorker);

    const journeymen = eligible.filter((w) => w.classification === "Journeyman").sort(byCost);
    const apprentices = eligible.filter((w) => w.classification === "Apprentice").sort(byCost);

    // Reserve cheapest journeymen for the journeyman minimum, then fill the
    // rest of the slot with whoever is cheapest overall
    const ordered = [
      ...journeymen.slice(0, jWorkersNeeded),
      ...[...journeymen.slice(jWorkersNeeded), ...apprentices].sort(byCost),
    ];

    let filled = 0;
    for (const worker of ordered) {
      if (filled >= workersNeeded) break;
      if (assigned.has(worker.workerId)) continue;

      assignments.push({ worker, slot });

      if (worker.classification === "Journeyman") {
        journeymanNeeded.set(pid, Math.max(0, (journeymanNeeded.get(pid) ?? 0) - hoursPerWorker));
      }

      assigned.add(worker.workerId);
      filled++;
    }

    if (filled < workersNeeded) {
      unmet.push({
        projectId: pid,
        projectName: project.projectName,
        trade,
        hoursShort: (workersNeeded - filled) * hoursPerWorker,
      });
    }
  }

  return { assignments, unmet };
}
