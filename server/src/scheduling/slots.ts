import type { ProjectWithTravel, Slot } from "./types.js";

/**
 * Converts project demand into an ordered list of slots to be filled.
 *
 * Each slot represents the workers needed for a single trade at a single
 * project. The number of workers is `ceil(hoursNeeded / 40)`, and each worker
 * covers an equal share of the hours.
 *
 * Slots are sorted by `requiredJourneymanHoursPerWeek` descending so that
 * projects with stricter journeyman requirements get first pick before
 * apprentice-only projects can consume the available journeymen.
 *
 * @param projects - The full list of projects with their trade hour demands.
 * 
 * @returns An ordered list of slots ready to be filled by `assignWorkers`.
 */
export function buildSlots(projects: ProjectWithTravel[]): Slot[] {
  const slots: Slot[] = [];

  for (const project of projects) {
    const demands: Record<string, number> = {
      plumber: project.plumberHoursNeeded,
      electrician: project.electricianHoursNeeded,
      painter: project.painterHoursNeeded,
    };

    for (const [trade, hoursNeeded] of Object.entries(demands)) {
      if (hoursNeeded === 0) continue;
      const workersNeeded = Math.ceil(hoursNeeded / 40);
      slots.push({ project, trade, workersNeeded, hoursPerWorker: hoursNeeded / workersNeeded });
    }
  }

  // Projects with higher journeyman requirements get first pick of journeymen
  slots.sort(
    (a, b) =>
      b.project.requiredJourneymanHoursPerWeek -
      a.project.requiredJourneymanHoursPerWeek
  );

  return slots;
}
