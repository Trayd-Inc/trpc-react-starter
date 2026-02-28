import { describe, it, expect } from "vitest";
import { schedule } from "../index.js";
import { makeWorker, makeProject } from "./fixtures.js";

describe("schedule", () => {
  it("includes every project in the output regardless of staffing", () => {
    const projects = [
      makeProject({ projectId: "P1", plumberHoursNeeded: 40 }),
      makeProject({ projectId: "P2", electricianHoursNeeded: 40 }),
    ];
    const result = schedule([], projects);
    const ids = result.projects.map((p) => p.projectId);
    expect(ids).toContain("P1");
    expect(ids).toContain("P2");
  });

  it("returns an empty workers array for projects that received no assignments", () => {
    const project = makeProject({ plumberHoursNeeded: 40 });
    const result = schedule([], [project]);
    expect(result.projects[0].workers).toHaveLength(0);
  });

  it("assigns workers to the correct project", () => {
    const project = makeProject({ projectId: "P1", plumberHoursNeeded: 40 });
    const worker = makeWorker({ trade: "plumber", travelTimes: { P1: 0 } });
    const result = schedule([worker], [project]);
    const p1 = result.projects.find((p) => p.projectId === "P1")!;
    expect(p1.workers).toHaveLength(1);
    expect(p1.workers[0].workerId).toBe(worker.workerId);
  });

  it("records unmet requirements when worker supply is insufficient", () => {
    const project = makeProject({ projectId: "P1", plumberHoursNeeded: 40 });
    const result = schedule([], [project]);
    expect(result.unmet).toHaveLength(1);
    expect(result.unmet[0].projectId).toBe("P1");
  });

  it("satisfies the journeyman constraint end-to-end", () => {
    const project = makeProject({
      projectId: "P1",
      electricianHoursNeeded: 40,
      requiredJourneymanHoursPerWeek: 40,
    });
    const journeyman = makeWorker({
      trade: "electrician",
      classification: "Journeyman",
      travelTimes: { P1: 0 },
    });
    const apprentice = makeWorker({
      trade: "electrician",
      classification: "Apprentice",
      hourlyRate: 10, // cheaper, but journeyman is required
      travelTimes: { P1: 0 },
    });
    const result = schedule([journeyman, apprentice], [project]);
    const p1 = result.projects.find((p) => p.projectId === "P1")!;
    expect(p1.workers.some((w) => w.classification === "Journeyman")).toBe(true);
  });

  it("does not assign a worker to more than one project", () => {
    const p1 = makeProject({ projectId: "P1", plumberHoursNeeded: 40 });
    const p2 = makeProject({ projectId: "P2", plumberHoursNeeded: 40 });
    const worker = makeWorker({ workerId: "W1", trade: "plumber", travelTimes: { P1: 0, P2: 0 } });
    const result = schedule([worker], [p1, p2]);
    const totalAssignments = result.projects.flatMap((p) => p.workers);
    const workerIds = totalAssignments.map((w) => w.workerId);
    expect(workerIds.filter((id) => id === "W1")).toHaveLength(1);
  });

  it("returns no unmet requirements when supply fully covers demand", () => {
    const project = makeProject({ projectId: "P1", plumberHoursNeeded: 40 });
    const worker = makeWorker({ trade: "plumber", travelTimes: { P1: 0 } });
    const result = schedule([worker], [project]);
    expect(result.unmet).toHaveLength(0);
  });
});
