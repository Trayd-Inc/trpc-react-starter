import { describe, it, expect } from "vitest";
import {
  groupByDay,
  dayCost,
  filterByProject,
  indexBy,
  projectCoverage,
} from "../derive";
import {
  fixtureAssignments,
  fixtureProjects,
  fixtureShortfalls,
  fixtureWorkers,
} from "../../test/fixtures";

describe("groupByDay", () => {
  it("buckets assignments into their day and seeds all five weekdays", () => {
    const byDay = groupByDay(fixtureAssignments);
    expect(byDay.size).toBe(5);
    expect(byDay.get(0)).toHaveLength(2);
    expect(byDay.get(1)).toHaveLength(2);
    expect(byDay.get(2)).toHaveLength(1);
    expect(byDay.get(3)).toHaveLength(0);
    expect(byDay.get(4)).toHaveLength(1);
    expect(byDay.get(0)!.every((a) => a.day === 0)).toBe(true);
  });
});

describe("dayCost", () => {
  it("sums assignment costs", () => {
    const monday = groupByDay(fixtureAssignments).get(0)!;
    expect(dayCost(monday)).toBe(690); // 480 + 210
    expect(dayCost([])).toBe(0);
  });
});

describe("filterByProject", () => {
  it('returns the input unchanged for "all"', () => {
    expect(filterByProject(fixtureAssignments, "all")).toEqual(
      fixtureAssignments
    );
  });

  it("narrows to a single project", () => {
    const p2 = filterByProject(fixtureAssignments, "p2");
    expect(p2).toHaveLength(2);
    expect(p2.every((a) => a.projectId === "p2")).toBe(true);
  });
});

describe("indexBy", () => {
  it("indexes items by the derived key", () => {
    const byId = indexBy(fixtureWorkers, (w) => w.workerId);
    expect(byId["w1"]?.name).toBe("Alice Johnson");
    expect(byId["w3"]?.trade).toBe("painter");
    expect(Object.keys(byId)).toHaveLength(3);
  });
});

describe("projectCoverage", () => {
  it("marks every project met when there are no shortfalls", () => {
    const cov = projectCoverage(fixtureProjects, []);
    expect(cov["p1"]).toEqual({ met: true, missing: [] });
    expect(cov["p2"]).toEqual({ met: true, missing: [] });
  });

  it("attaches shortfalls to their project and marks it unmet", () => {
    const cov = projectCoverage(fixtureProjects, fixtureShortfalls);
    expect(cov["p1"]?.met).toBe(false);
    expect(cov["p1"]?.missing).toHaveLength(1);
    expect(cov["p1"]?.missing[0]?.kind).toBe("journeyman");
    expect(cov["p2"]?.met).toBe(false);
    expect(cov["p2"]?.missing[0]?.trade).toBe("painter");
  });
});
