import type { WorkerWithTravel } from "./types.js";

export const TRAVEL_COST_PER_MIN = 0.5;
export const WORK_DAYS_PER_WEEK = 5;

/**
 * Returns the one-way travel time in minutes from a worker's location to a
 * given project. Falls back to 0 if no travel record exists.
 *
 * @param worker - The worker whose travel times are searched.
 * @param projectId - The ID of the destination project.
 * 
 * @returns Travel time in minutes for the worker to the project.
 */
export function travelMinutes(worker: WorkerWithTravel, projectId: string): number {
  return worker.travelTimes.find((t: { projectId: string; minutes: number }) => t.projectId === projectId)?.minutes ?? 0;
}

/**
 * Computes a combined weekly cost score for assigning a worker to a project.
 *
 * The score combines:
 * - Weekly labor cost: `hourlyRate × hoursPerWorker`
 * - Weekly travel cost: `travelMinutes × 2 (round trip) × 5 (days) × TRAVEL_COST_PER_MIN`
 *
 * Used to rank candidates when filling a slot — lower is better.
 *
 * @param worker - The worker being evaluated.
 * @param projectId - The ID of the project the worker would be assigned to.
 * @param hoursPerWorker - The number of hours the worker would contribute that week.
 * 
 * @returns The total weekly cost score for the worker-project assignment.
 */
export function costScore(
  worker: WorkerWithTravel,
  projectId: string,
  hoursPerWorker: number
): number {
  const labor = worker.hourlyRate * hoursPerWorker;
  const travel = travelMinutes(worker, projectId) * 2 * WORK_DAYS_PER_WEEK * TRAVEL_COST_PER_MIN;
  return labor + travel;
}
