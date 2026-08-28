import { describe, it, expect, afterEach } from "vitest";
import { render, screen, within, cleanup } from "@testing-library/react";
import { WeekGrid } from "../WeekGrid";

afterEach(cleanup);
import { indexBy } from "../../lib/derive";
import {
  fixtureAssignments,
  fixtureProjects,
  fixtureWorkers,
} from "../../test/fixtures";

const workersById = indexBy(fixtureWorkers, (w) => w.workerId);
const projectsById = indexBy(fixtureProjects, (p) => p.projectId);

function renderGrid() {
  return render(
    <WeekGrid
      assignments={fixtureAssignments}
      workersById={workersById}
      projectsById={projectsById}
    />
  );
}

describe("WeekGrid", () => {
  it("renders five day columns Mon-Fri", () => {
    renderGrid();
    for (let d = 0; d < 5; d++) {
      expect(screen.getByTestId(`day-column-${d}`)).toBeInTheDocument();
    }
    expect(screen.getByText("Mon")).toBeInTheDocument();
    expect(screen.getByText("Fri")).toBeInTheDocument();
  });

  it("puts assignments in the correct day column", () => {
    renderGrid();
    const monday = within(screen.getByTestId("day-column-0"));
    expect(monday.getByText("Alice Johnson")).toBeInTheDocument();
    expect(monday.getByText("Bob Smith")).toBeInTheDocument();

    const wednesday = within(screen.getByTestId("day-column-2"));
    expect(wednesday.getByText("Carla Reyes")).toBeInTheDocument();
    expect(wednesday.queryByText("Alice Johnson")).not.toBeInTheDocument();

    // Thursday has no assignments in the fixture
    const thursday = within(screen.getByTestId("day-column-3"));
    expect(thursday.getByText("No crew")).toBeInTheDocument();
  });

  it("renders day cost totals", () => {
    renderGrid();
    const monday = within(screen.getByTestId("day-column-0"));
    expect(monday.getByText("$690.00")).toBeInTheDocument(); // 480 + 210
    const friday = within(screen.getByTestId("day-column-4"));
    expect(friday.getAllByText("$60.00").length).toBeGreaterThan(0);
  });
});
