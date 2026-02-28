import { describe, it, expect } from "vitest";
import { assignWorkers } from "../assign.js";
import { buildSlots } from "../slots.js";
import { makeWorker, makeProject } from "./fixtures.js";

describe("assignWorkers", () => {
  it("only assigns workers whose trade matches the slot", () => {
    const project = makeProject({ projectId: "P1", plumberHoursNeeded: 40 });
    const [slot] = buildSlots([project]);
    const workers = [
      makeWorker({ trade: "electrician", travelTimes: { P1: 10 } }),
      makeWorker({ trade: "plumber", travelTimes: { P1: 10 } }),
    ];
    const { assignments } = assignWorkers([slot], workers);
    expect(assignments).toHaveLength(1);
    expect(assignments[0].worker.trade).toBe("plumber");
  });

  it("does not assign the same worker to more than one project", () => {
    const p1 = makeProject({ projectId: "P1", plumberHoursNeeded: 40 });
    const p2 = makeProject({ projectId: "P2", plumberHoursNeeded: 40 });
    const worker = makeWorker({ workerId: "W1", trade: "plumber", travelTimes: { P1: 5, P2: 5 } });
    const slots = buildSlots([p1, p2]);
    const { assignments } = assignWorkers(slots, [worker]);
    const projectIds = assignments.map((a) => a.slot.project.projectId);
    expect(new Set(projectIds).size).toBe(projectIds.length); // no duplicate projects for same worker
    expect(assignments).toHaveLength(1); // only one assignment since only one worker
  });

  it("selects the cheapest worker when no journeyman requirement exists", () => {
    const project = makeProject({ projectId: "P1", plumberHoursNeeded: 40 });
    const [slot] = buildSlots([project]);
    // W1: labor = 30*40=1200, travel = 10*2*5*0.5=50 → total = 1250
    // W2: labor = 25*40=1000, travel = 60*2*5*0.5=300 → total = 1300
    const workers = [
      makeWorker({ workerId: "W1", trade: "plumber", hourlyRate: 30, travelTimes: { P1: 10 } }),
      makeWorker({ workerId: "W2", trade: "plumber", hourlyRate: 25, travelTimes: { P1: 60 } }),
    ];
    const { assignments } = assignWorkers([slot], workers);
    expect(assignments[0].worker.workerId).toBe("W1");
  });

  it("reserves a journeyman when the project has a journeyman hour requirement", () => {
    const project = makeProject({ projectId: "P1", electricianHoursNeeded: 40, requiredJourneymanHoursPerWeek: 40 });
    const [slot] = buildSlots([project]);
    const workers = [
      // Apprentice is cheaper but journeyman is required
      makeWorker({ workerId: "A1", trade: "electrician", classification: "Apprentice", hourlyRate: 20, travelTimes: { P1: 0 } }),
      makeWorker({ workerId: "J1", trade: "electrician", classification: "Journeyman", hourlyRate: 80, travelTimes: { P1: 0 } }),
    ];
    const { assignments } = assignWorkers([slot], workers);
    expect(assignments[0].worker.workerId).toBe("J1");
  });

  it("fills remaining seats with the cheapest available worker after the journeyman requirement is met", () => {
    // Project needs 2 electricians (48hrs → 24hrs each), 16 journeyman hours required
    // ceil(16 / 24) = 1 journeyman needed; second seat goes to cheapest remaining
    const project = makeProject({ projectId: "P1", electricianHoursNeeded: 48, requiredJourneymanHoursPerWeek: 16 });
    const slots = buildSlots([project]);
    const workers = [
      makeWorker({ workerId: "J1", trade: "electrician", classification: "Journeyman", hourlyRate: 60, travelTimes: { P1: 0 } }),
      makeWorker({ workerId: "A1", trade: "electrician", classification: "Apprentice", hourlyRate: 20, travelTimes: { P1: 0 } }),
      makeWorker({ workerId: "A2", trade: "electrician", classification: "Apprentice", hourlyRate: 30, travelTimes: { P1: 0 } }),
    ];
    const { assignments } = assignWorkers(slots, workers);
    const ids = assignments.map((a) => a.worker.workerId);
    expect(ids).toContain("J1");
    expect(ids).toContain("A1"); // cheapest apprentice fills second seat
  });

  it("records an unmet requirement when there are not enough eligible workers", () => {
    const project = makeProject({ projectId: "P1", plumberHoursNeeded: 48 }); // needs 2 plumbers
    const slots = buildSlots([project]);
    const workers = [makeWorker({ trade: "plumber", travelTimes: { P1: 0 } })]; // only 1 available
    const { unmet } = assignWorkers(slots, workers);
    expect(unmet).toHaveLength(1);
    expect(unmet[0].projectId).toBe("P1");
    expect(unmet[0].trade).toBe("plumber");
    expect(unmet[0].hoursShort).toBe(24); // one worker short at 24hrs each
  });

  it("returns empty assignments and no unmet when there are no slots", () => {
    const { assignments, unmet } = assignWorkers([], []);
    expect(assignments).toHaveLength(0);
    expect(unmet).toHaveLength(0);
  });
});
