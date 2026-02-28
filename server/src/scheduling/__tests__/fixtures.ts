import type { WorkerWithTravel, ProjectWithTravel } from "../types.js";

let _id = 0;
const nextId = () => ++_id;

interface WorkerOptions {
  workerId?: string;
  name?: string;
  trade?: string;
  classification?: "Journeyman" | "Apprentice";
  hourlyRate?: number;
  /** Map of projectId → travel minutes */
  travelTimes?: Record<string, number>;
}

interface ProjectOptions {
  projectId?: string;
  projectName?: string;
  requiredJourneymanHoursPerWeek?: number;
  plumberHoursNeeded?: number;
  electricianHoursNeeded?: number;
  painterHoursNeeded?: number;
}

export function makeWorker(opts: WorkerOptions = {}): WorkerWithTravel {
  const id = nextId();
  const workerId = opts.workerId ?? `W${id}`;
  const travelTimes = Object.entries(opts.travelTimes ?? {}).map(
    ([projectId, minutes]) => ({ id: nextId(), workerId, projectId, minutes })
  );
  return {
    id,
    workerId,
    name: opts.name ?? `Worker ${id}`,
    trade: opts.trade ?? "plumber",
    classification: opts.classification ?? "Apprentice",
    hourlyRate: opts.hourlyRate ?? 30,
    travelTimes,
  };
}

export function makeProject(opts: ProjectOptions = {}): ProjectWithTravel {
  const id = nextId();
  return {
    id,
    projectId: opts.projectId ?? `P${id}`,
    projectName: opts.projectName ?? `Project ${id}`,
    requiredJourneymanHoursPerWeek: opts.requiredJourneymanHoursPerWeek ?? 0,
    plumberHoursNeeded: opts.plumberHoursNeeded ?? 0,
    electricianHoursNeeded: opts.electricianHoursNeeded ?? 0,
    painterHoursNeeded: opts.painterHoursNeeded ?? 0,
    travelTimes: [],
  };
}
