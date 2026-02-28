import { describe, it, expect } from "vitest";
import { travelMinutes, costScore } from "../helpers.js";
import { makeWorker } from "./fixtures.js";

describe("travelMinutes", () => {
  it("returns the travel time for a known project", () => {
    const worker = makeWorker({ travelTimes: { P001: 30 } });
    expect(travelMinutes(worker, "P001")).toBe(30);
  });

  it("returns 0 when no travel record exists for the project", () => {
    const worker = makeWorker({ travelTimes: {} });
    expect(travelMinutes(worker, "P001")).toBe(0);
  });

  it("returns the correct entry when a worker has multiple travel records", () => {
    const worker = makeWorker({ travelTimes: { P001: 10, P002: 45, P003: 90 } });
    expect(travelMinutes(worker, "P002")).toBe(45);
  });
});

describe("costScore", () => {
  it("computes the sum of weekly labor cost and weekly travel cost", () => {
    // labor = 20 * 40 = 800
    // travel = 30 min * 2 (round trip) * 5 (days) * 0.5 ($/min) = 150
    const worker = makeWorker({ hourlyRate: 20, travelTimes: { P001: 30 } });
    expect(costScore(worker, "P001", 40)).toBe(950);
  });

  it("equals labor cost only when travel time is zero", () => {
    const worker = makeWorker({ hourlyRate: 25, travelTimes: { P001: 0 } });
    expect(costScore(worker, "P001", 40)).toBe(1000);
  });

  it("scales labor cost proportionally with hoursPerWorker", () => {
    const worker = makeWorker({ hourlyRate: 50, travelTimes: { P001: 0 } });
    expect(costScore(worker, "P001", 20)).toBe(1000);
    expect(costScore(worker, "P001", 40)).toBe(2000);
  });

  it("returns a lower score for a worker with shorter travel time", () => {
    const near = makeWorker({ hourlyRate: 30, travelTimes: { P001: 10 } });
    const far = makeWorker({ hourlyRate: 30, travelTimes: { P001: 60 } });
    expect(costScore(near, "P001", 40)).toBeLessThan(costScore(far, "P001", 40));
  });
});
