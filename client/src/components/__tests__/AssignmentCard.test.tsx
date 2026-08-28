import { describe, it, expect, afterEach } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import { AssignmentCard } from "../AssignmentCard";

afterEach(cleanup);
import { fixtureAssignments } from "../../test/fixtures";

const journeyman = fixtureAssignments[0]; // w1, plumber, 420 work / 480 paid, $480
const apprentice = fixtureAssignments[1]; // w2, electrician, no J badge

describe("AssignmentCard", () => {
  it("renders name, capitalized trade, hours, and cost", () => {
    render(
      <AssignmentCard assignment={journeyman} workerName="Alice Johnson" />
    );
    expect(screen.getByText("Alice Johnson")).toBeInTheDocument();
    expect(screen.getByText("Plumber")).toBeInTheDocument();
    expect(screen.getByText(/7\.0h on site/)).toBeInTheDocument();
    expect(screen.getByText(/8\.0h paid/)).toBeInTheDocument();
    expect(screen.getByText("$480.00")).toBeInTheDocument();
  });

  it("shows the J badge for a journeyman", () => {
    render(
      <AssignmentCard assignment={journeyman} workerName="Alice Johnson" />
    );
    expect(screen.getByText("J")).toBeInTheDocument();
  });

  it("does not show the J badge for an apprentice", () => {
    render(<AssignmentCard assignment={apprentice} workerName="Bob Smith" />);
    expect(screen.queryByText("J")).not.toBeInTheDocument();
  });

  it("shows a project tag only when showProject is set", () => {
    const { rerender } = render(
      <AssignmentCard
        assignment={journeyman}
        workerName="Alice Johnson"
        projectName="Riverside Tower"
      />
    );
    expect(screen.queryByText("Riverside Tower")).not.toBeInTheDocument();
    rerender(
      <AssignmentCard
        assignment={journeyman}
        workerName="Alice Johnson"
        projectName="Riverside Tower"
        showProject
      />
    );
    expect(screen.getByText("Riverside Tower")).toBeInTheDocument();
  });
});
