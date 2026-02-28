import { describe, it, expect } from "vitest";
import { buildSlots } from "../slots.js";
import { makeProject } from "./fixtures.js";

describe("buildSlots", () => {
  it("creates one slot per trade with non-zero demand", () => {
    const project = makeProject({ plumberHoursNeeded: 32, electricianHoursNeeded: 16 });
    const slots = buildSlots([project]);
    const trades = slots.map((s) => s.trade);
    expect(trades).toContain("plumber");
    expect(trades).toContain("electrician");
    expect(trades).not.toContain("painter");
  });

  it("excludes trades with zero hours", () => {
    const project = makeProject({ plumberHoursNeeded: 0, electricianHoursNeeded: 0, painterHoursNeeded: 0 });
    expect(buildSlots([project])).toHaveLength(0);
  });

  it("sets workersNeeded to ceil(hoursNeeded / 40)", () => {
    const project = makeProject({ plumberHoursNeeded: 48 });
    const [slot] = buildSlots([project]);
    expect(slot.workersNeeded).toBe(2); // ceil(48 / 40)
  });

  it("distributes hours evenly across workers", () => {
    const project = makeProject({ plumberHoursNeeded: 48 });
    const [slot] = buildSlots([project]);
    expect(slot.hoursPerWorker).toBe(24); // 48 / 2
  });

  it("sets workersNeeded to 1 when hours fit within a single worker's week", () => {
    const project = makeProject({ electricianHoursNeeded: 32 });
    const [slot] = buildSlots([project]);
    expect(slot.workersNeeded).toBe(1);
    expect(slot.hoursPerWorker).toBe(32);
  });

  it("sorts slots by requiredJourneymanHoursPerWeek descending", () => {
    const low = makeProject({ projectId: "LOW", requiredJourneymanHoursPerWeek: 8, plumberHoursNeeded: 16 });
    const high = makeProject({ projectId: "HIGH", requiredJourneymanHoursPerWeek: 32, electricianHoursNeeded: 16 });
    const slots = buildSlots([low, high]);
    expect(slots[0].project.projectId).toBe("HIGH");
    expect(slots[1].project.projectId).toBe("LOW");
  });

  it("preserves the project reference on each slot", () => {
    const project = makeProject({ plumberHoursNeeded: 40 });
    const [slot] = buildSlots([project]);
    expect(slot.project).toBe(project);
  });
});
