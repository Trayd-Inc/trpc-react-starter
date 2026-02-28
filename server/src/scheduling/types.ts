import type { Worker, Project, TravelTime } from "@prisma/client";

export type WorkerWithTravel = Worker & { travelTimes: TravelTime[] };
export type ProjectWithTravel = Project & { travelTimes: TravelTime[] };

export interface WorkerAssignment {
  workerId: string;
  workerName: string;
  trade: string;
  classification: string;
  hoursPerWeek: number;
  laborCost: number;
  travelCost: number;
  totalCost: number;
}

export interface ProjectSchedule {
  projectId: string;
  projectName: string;
  workers: WorkerAssignment[];
  totalCost: number;
}

export interface UnmetRequirement {
  projectId: string;
  projectName: string;
  trade: string;
  hoursShort: number;
}

export interface WeeklySchedule {
  projects: ProjectSchedule[];
  unmet: UnmetRequirement[];
}

// Internal — not exported from the public API
export interface Slot {
  project: ProjectWithTravel;
  trade: string;
  workersNeeded: number;
  hoursPerWorker: number;
}

export interface RawAssignment {
  worker: WorkerWithTravel;
  slot: Slot;
}
