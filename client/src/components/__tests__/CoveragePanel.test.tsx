import { describe, it, expect, afterEach } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import { CoveragePanel } from "../CoveragePanel";

afterEach(cleanup);
import { fixtureProjects, fixtureShortfalls } from "../../test/fixtures";

describe("CoveragePanel", () => {
  it("collapses to an all-green summary when every requirement is met", () => {
    render(<CoveragePanel projects={fixtureProjects} shortfalls={[]} />);
    expect(
      screen.getByText("All project requirements met")
    ).toBeInTheDocument();
    expect(screen.queryByText("Riverside Tower")).not.toBeInTheDocument();
  });

  it("shows missing hours per project when there are shortfalls", () => {
    render(
      <CoveragePanel
        projects={fixtureProjects}
        shortfalls={fixtureShortfalls}
      />
    );
    expect(
      screen.queryByText("All project requirements met")
    ).not.toBeInTheDocument();
    expect(screen.getByText("Riverside Tower")).toBeInTheDocument();
    expect(screen.getByText("Harbor Lofts")).toBeInTheDocument();
    // p1: journeyman short 120 min -> 2.0h
    expect(screen.getByText(/Journeyman short 2\.0h/)).toBeInTheDocument();
    // p2: painter short 90 min -> 1.5h
    expect(screen.getByText(/Painter short 1\.5h/)).toBeInTheDocument();
    expect(screen.getAllByText("Short")).toHaveLength(2);
  });
});
