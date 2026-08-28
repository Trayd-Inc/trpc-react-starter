import type {
  AssignmentOutput,
  ScheduleView,
  Shortfall,
  WorkerInput,
  ProjectInput,
} from "../../../server/src/scheduler/types.js";

export const fixtureWorkers: WorkerInput[] = [
  {
    workerId: "w1",
    name: "Alice Johnson",
    trade: "plumber",
    classification: "Journeyman",
    hourlyRate: 60,
  },
  {
    workerId: "w2",
    name: "Bob Smith",
    trade: "electrician",
    classification: "Apprentice",
    hourlyRate: 30,
  },
  {
    workerId: "w3",
    name: "Carla Reyes",
    trade: "painter",
    classification: "Apprentice",
    hourlyRate: 25,
  },
];

export const fixtureProjects: ProjectInput[] = [
  {
    projectId: "p1",
    projectName: "Riverside Tower",
    journeymanHoursPerWeek: 8,
    tradeHours: { plumber: 16, electrician: 8 },
  },
  {
    projectId: "p2",
    projectName: "Harbor Lofts",
    journeymanHoursPerWeek: 0,
    tradeHours: { painter: 12 },
  },
];

export const fixtureAssignments: AssignmentOutput[] = [
  {
    day: 0,
    workerId: "w1",
    projectId: "p1",
    trade: "plumber",
    isJourneyman: true,
    workMinutes: 420,
    commuteMinutes: 60,
    paidMinutes: 480,
    journeymanMinutes: 420,
    cost: 480,
  },
  {
    day: 0,
    workerId: "w2",
    projectId: "p1",
    trade: "electrician",
    isJourneyman: false,
    workMinutes: 390,
    commuteMinutes: 30,
    paidMinutes: 420,
    journeymanMinutes: 0,
    cost: 210,
  },
  {
    day: 1,
    workerId: "w1",
    projectId: "p1",
    trade: "plumber",
    isJourneyman: true,
    workMinutes: 420,
    commuteMinutes: 60,
    paidMinutes: 480,
    journeymanMinutes: 60,
    cost: 480,
  },
  {
    day: 1,
    workerId: "w3",
    projectId: "p2",
    trade: "painter",
    isJourneyman: false,
    workMinutes: 450,
    commuteMinutes: 30,
    paidMinutes: 480,
    journeymanMinutes: 0,
    cost: 200,
  },
  {
    day: 2,
    workerId: "w3",
    projectId: "p2",
    trade: "painter",
    isJourneyman: false,
    workMinutes: 270,
    commuteMinutes: 30,
    paidMinutes: 300,
    journeymanMinutes: 0,
    cost: 125,
  },
  {
    day: 4,
    workerId: "w2",
    projectId: "p1",
    trade: "electrician",
    isJourneyman: false,
    workMinutes: 90,
    commuteMinutes: 30,
    paidMinutes: 120,
    journeymanMinutes: 0,
    cost: 60,
  },
];

/** A fully covered, feasible week. */
export const fixtureSchedule: ScheduleView = {
  id: "sched-1",
  createdAt: "2026-08-24T08:00:00.000Z",
  totalCost: 1555,
  feasible: true,
  assignments: fixtureAssignments,
  shortfalls: [],
  workers: fixtureWorkers,
  projects: fixtureProjects,
};

/** Shortfalls to overlay on the fixture for infeasible-state tests. */
export const fixtureShortfalls: Shortfall[] = [
  {
    projectId: "p1",
    kind: "journeyman",
    missingMinutes: 120,
  },
  {
    projectId: "p2",
    kind: "trade",
    trade: "painter",
    missingMinutes: 90,
  },
];
