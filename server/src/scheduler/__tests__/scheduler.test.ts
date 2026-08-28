import { describe, it, expect } from "vitest";
import { computeSchedule } from "../computeSchedule.js";
import { normalizeTrade } from "../normalize.js";
import { loadN20, makeInput, project, travelKey, worker } from "./fixtures.js";

describe("computeSchedule", () => {
  it("meets trade requirements exactly on a minimal input (no overshoot)", () => {
    const input = makeInput({
      workers: [worker({ workerId: "W1", trade: "plumber", hourlyRate: 30 })],
      projects: [project({ projectId: "P1", tradeHours: { plumber: 10 } })],
    });
    const result = computeSchedule(input);

    const delivered = result.assignments
      .filter((a) => a.projectId === "P1" && a.trade === "plumber")
      .reduce((sum, a) => sum + a.workMinutes, 0);
    expect(delivered).toBe(10 * 60);
    expect(result.feasible).toBe(true);
    expect(result.shortfalls).toEqual([]);
    for (const a of result.assignments) {
      expect(Number.isInteger(a.workMinutes)).toBe(true);
    }
  });

  it("counts commute inside the 8h cap: paid = worked + commute, cost uses paidMinutes", () => {
    const input = makeInput({
      workers: [worker({ workerId: "W1", trade: "plumber", hourlyRate: 60 })],
      projects: [project({ projectId: "P1", tradeHours: { plumber: 7 } })],
      travelMinutes: { [travelKey("W1", "P1")]: 30 },
    });
    const result = computeSchedule(input);

    expect(result.assignments).toHaveLength(1);
    const a = result.assignments[0];
    expect(a.paidMinutes).toBe(a.workMinutes + a.commuteMinutes);
    expect(a.paidMinutes).toBe(480);
    expect(a.cost).toBe(60 * (480 / 60)); // rate * paidMinutes / 60
    expect(result.feasible).toBe(true);
  });

  it("doubles the one-way commute: 30-min one-way => commuteMinutes 60, workMinutes 420 on a full day", () => {
    const input = makeInput({
      workers: [worker({ workerId: "W1", trade: "plumber", hourlyRate: 30 })],
      projects: [project({ projectId: "P1", tradeHours: { plumber: 8 } })],
      travelMinutes: { [travelKey("W1", "P1")]: 30 },
    });
    const result = computeSchedule(input);

    const fullDay = result.assignments.find((a) => a.paidMinutes === 480);
    expect(fullDay).toBeDefined();
    expect(fullDay!.commuteMinutes).toBe(60);
    expect(fullDay!.workMinutes).toBe(420);
    const delivered = result.assignments.reduce((s, a) => s + a.workMinutes, 0);
    expect(delivered).toBe(8 * 60);
  });

  it("double-counts journeyman minutes toward trade AND journeyman demand", () => {
    const input = makeInput({
      workers: [
        worker({
          workerId: "J1",
          trade: "plumber",
          classification: "Journeyman",
          hourlyRate: 80,
        }),
      ],
      projects: [
        project({ projectId: "P1", journeymanHoursPerWeek: 8, tradeHours: { plumber: 8 } }),
      ],
    });
    const result = computeSchedule(input);

    expect(result.feasible).toBe(true);
    expect(result.shortfalls).toEqual([]);
    expect(result.assignments).toHaveLength(1);
    const a = result.assignments[0];
    expect(a.workMinutes).toBe(480);
    expect(a.journeymanMinutes).toBe(480); // same minutes credited to both demands
  });

  it("meets journeyman demand cross-trade when the demanded trade has no journeymen", () => {
    const input = makeInput({
      workers: [
        worker({ workerId: "A1", trade: "plumber", classification: "Apprentice", hourlyRate: 25 }),
        worker({
          workerId: "J1",
          trade: "electrician",
          classification: "Journeyman",
          hourlyRate: 50,
        }),
      ],
      projects: [
        project({ projectId: "P1", journeymanHoursPerWeek: 4, tradeHours: { plumber: 8 } }),
      ],
    });
    const result = computeSchedule(input);

    expect(result.feasible).toBe(true);
    const jAssignments = result.assignments.filter((a) => a.workerId === "J1");
    expect(jAssignments).toHaveLength(1);
    expect(jAssignments[0].trade).toBe("electrician");
    expect(jAssignments[0].journeymanMinutes).toBe(4 * 60);
    const plumberDelivered = result.assignments
      .filter((a) => a.workerId === "A1" && a.trade === "plumber")
      .reduce((s, a) => s + a.workMinutes, 0);
    expect(plumberDelivered).toBe(8 * 60);
  });

  it("allows pure-journeyman work when trade demand is zero (no invented trade shortfall)", () => {
    const input = makeInput({
      workers: [
        worker({
          workerId: "J1",
          trade: "electrician",
          classification: "Journeyman",
          hourlyRate: 50,
        }),
      ],
      projects: [project({ projectId: "P1", journeymanHoursPerWeek: 4, tradeHours: {} })],
    });
    const result = computeSchedule(input);

    expect(result.feasible).toBe(true);
    expect(result.shortfalls).toEqual([]);
    expect(result.assignments).toHaveLength(1);
    expect(result.assignments[0].workMinutes).toBe(240);
    expect(result.assignments[0].journeymanMinutes).toBe(240);
  });

  it("excludes a pair whose doubled commute fills the day; worker still usable nearby", () => {
    const input = makeInput({
      workers: [worker({ workerId: "W1", trade: "plumber", hourlyRate: 30 })],
      projects: [
        project({ projectId: "P1", tradeHours: { plumber: 8 } }),
        project({ projectId: "P2", tradeHours: { plumber: 4 } }),
      ],
      travelMinutes: {
        [travelKey("W1", "P1")]: 240, // 2*240 = 480 => prodMin 0 => excluded
        [travelKey("W1", "P2")]: 10,
      },
    });
    const result = computeSchedule(input);

    expect(result.assignments.filter((a) => a.projectId === "P1")).toHaveLength(0);
    const p2 = result.assignments.filter((a) => a.projectId === "P2");
    expect(p2.reduce((s, a) => s + a.workMinutes, 0)).toBe(4 * 60);
    expect(result.feasible).toBe(false);
    expect(result.shortfalls).toEqual([
      { projectId: "P1", kind: "trade", trade: "plumber", missingMinutes: 8 * 60 },
    ]);
  });

  it("returns best-effort + shortfalls on infeasible demand, never throws", () => {
    const input = makeInput({
      workers: [worker({ workerId: "W1", trade: "plumber", hourlyRate: 30 })],
      projects: [project({ projectId: "P1", tradeHours: { plumber: 48 } })],
    });
    const demand = 48 * 60;
    let result!: ReturnType<typeof computeSchedule>;
    expect(() => {
      result = computeSchedule(input);
    }).not.toThrow();

    const delivered = result.assignments.reduce((s, a) => s + a.workMinutes, 0);
    expect(delivered).toBe(5 * 480); // 5 full days, capacity-bound
    expect(result.feasible).toBe(false);
    const missing = result.shortfalls.reduce((s, sf) => s + sf.missingMinutes, 0);
    expect(missing).toBe(demand - delivered);
  });

  it("gives a zero-demand project no assignments", () => {
    const input = makeInput({
      workers: [worker({ workerId: "W1", trade: "plumber", hourlyRate: 30 })],
      projects: [
        project({ projectId: "P1", tradeHours: { plumber: 8 } }),
        project({ projectId: "P2", tradeHours: { plumber: 0, electrician: 0 } }),
      ],
    });
    const result = computeSchedule(input);

    expect(result.assignments.filter((a) => a.projectId === "P2")).toHaveLength(0);
    expect(result.feasible).toBe(true);
  });

  it("holds structural invariants on n20", () => {
    const result = computeSchedule(loadN20());

    const workerDays = new Set<string>();
    const daysPerWorker = new Map<string, Set<number>>();
    for (const a of result.assignments) {
      const key = `${a.workerId}|${a.day}`;
      expect(workerDays.has(key)).toBe(false); // <= 1 project per worker-day
      workerDays.add(key);
      const days = daysPerWorker.get(a.workerId) ?? new Set<number>();
      days.add(a.day);
      daysPerWorker.set(a.workerId, days);
      expect(a.paidMinutes).toBeLessThanOrEqual(480);
      expect(a.trade).toBe(a.trade.toLowerCase());
      expect(a.workMinutes).toBeGreaterThanOrEqual(1);
    }
    for (const days of daysPerWorker.values()) {
      expect(days.size).toBeLessThanOrEqual(5);
    }
  });

  it("schedules n20 feasibly, meeting all 336 trade-hours and >= 80 journeyman-hours", () => {
    const input = loadN20();
    const result = computeSchedule(input);

    expect(result.feasible).toBe(true);
    expect(result.shortfalls).toEqual([]);

    // Every (project, trade) demand is met; total demand is 336h = 20160 min.
    const deliveredByProjectTrade = new Map<string, number>();
    for (const a of result.assignments) {
      const key = `${a.projectId}|${a.trade}`;
      deliveredByProjectTrade.set(key, (deliveredByProjectTrade.get(key) ?? 0) + a.workMinutes);
    }
    let creditedTradeMinutes = 0;
    for (const p of input.projects) {
      for (const [t, hours] of Object.entries(p.tradeHours)) {
        const delivered = deliveredByProjectTrade.get(`${p.projectId}|${t}`) ?? 0;
        expect(delivered).toBeGreaterThanOrEqual(hours * 60);
        creditedTradeMinutes += Math.min(delivered, hours * 60);
      }
    }
    expect(creditedTradeMinutes).toBe(336 * 60);

    // Total productive minutes: 20160 of trade demand plus a deterministic 456
    // minutes of journeyman-forced work at P002 — the spec'd greedy covers the
    // journeyman remainder there with a painter journeyman after painter trade
    // demand is nearly exhausted (allowed, same mechanism as pure-J work).
    const delivered = result.assignments.reduce((s, a) => s + a.workMinutes, 0);
    expect(delivered).toBe(336 * 60 + 456);

    const jCredited = result.assignments.reduce((s, a) => s + a.journeymanMinutes, 0);
    expect(jCredited).toBeGreaterThanOrEqual(80 * 60);
    expect(result.totalCost).toMatchInlineSnapshot(`13334.77`);
  });

  it("is deterministic: two runs on n20 are deep-equal", () => {
    const a = computeSchedule(loadN20());
    const b = computeSchedule(loadN20());
    expect(a).toEqual(b);
  });

  it("trims the final partial day exactly when demand is not divisible by a full day", () => {
    const input = makeInput({
      workers: [worker({ workerId: "W1", trade: "plumber", hourlyRate: 30 })],
      projects: [project({ projectId: "P1", tradeHours: { plumber: 10 } })], // 600 min
    });
    const result = computeSchedule(input);

    const partials = result.assignments.filter((a) => a.workMinutes < 480);
    expect(partials).toHaveLength(1);
    expect(partials[0].workMinutes).toBe(600 - 480); // exact remainder
    const delivered = result.assignments.reduce((s, a) => s + a.workMinutes, 0);
    expect(delivered).toBe(600);
  });

  it("normalizeTrade lowercases known trades and throws on unknown ones", () => {
    expect(normalizeTrade("Plumber")).toBe("plumber");
    expect(normalizeTrade("electrician")).toBe("electrician");
    expect(() => normalizeTrade("Carpenter")).toThrow();
  });

  it("uses only the given days and their slot count when days=[2,3,4]", () => {
    const input = makeInput({
      workers: [worker({ workerId: "W1", trade: "plumber", hourlyRate: 30 })],
      projects: [project({ projectId: "P1", tradeHours: { plumber: 30 } })], // 1800 min
      days: [2, 3, 4],
    });
    const result = computeSchedule(input);

    expect(result.assignments).toHaveLength(3); // slotsLeft = 3
    for (const a of result.assignments) {
      expect([2, 3, 4]).toContain(a.day);
    }
    const delivered = result.assignments.reduce((s, a) => s + a.workMinutes, 0);
    expect(delivered).toBe(3 * 480);
    expect(result.shortfalls).toEqual([
      { projectId: "P1", kind: "trade", trade: "plumber", missingMinutes: 1800 - 1440 },
    ]);
  });
});
