import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { SchedulePage } from "../SchedulePage";

const { mockUseQuery } = vi.hoisted(() => ({
  mockUseQuery: vi.fn(),
}));

vi.mock("../../utils/trpc", () => ({
  trpc: {
    schedule: {
      run: {
        useQuery: mockUseQuery,
      },
    },
  },
}));

const sampleSchedule = {
  projects: [
    {
      projectId: "P001",
      projectName: "Riverside Complex",
      totalCost: 1500,
      workers: [
        {
          workerId: "W001",
          workerName: "Worker 1",
          trade: "plumber",
          classification: "Apprentice",
          hoursPerWeek: 32,
          laborCost: 718,
          travelCost: 30,
          totalCost: 748,
        },
      ],
    },
    {
      projectId: "P002",
      projectName: "Liberty Tower",
      totalCost: 0,
      workers: [],
    },
  ],
  unmet: [],
};

function renderSchedulePage(onLogout = vi.fn()) {
  return render(<SchedulePage email="user@example.com" onLogout={onLogout} />);
}

describe("SchedulePage", () => {
  beforeEach(() => {
    mockUseQuery.mockReturnValue({ data: undefined, isFetching: false, error: null });
  });

  it("renders the Auto Schedule button", () => {
    renderSchedulePage();
    expect(screen.getByRole("button", { name: /auto schedule/i })).toBeInTheDocument();
  });

  it("shows the logged-in email in the header", () => {
    renderSchedulePage();
    expect(screen.getByText("user@example.com")).toBeInTheDocument();
  });

  it("shows the empty state before the button is clicked", () => {
    renderSchedulePage();
    expect(screen.getByText(/auto schedule/i, { selector: "span" })).toBeInTheDocument();
    expect(screen.queryByText("Riverside Complex")).not.toBeInTheDocument();
  });

  it("shows a loading label while fetching", () => {
    mockUseQuery.mockReturnValue({ data: undefined, isFetching: true, error: null });
    renderSchedulePage();
    expect(screen.getByRole("button", { name: /scheduling/i })).toBeInTheDocument();
  });

  it("disables the button while fetching", () => {
    mockUseQuery.mockReturnValue({ data: undefined, isFetching: true, error: null });
    renderSchedulePage();
    expect(screen.getByRole("button", { name: /scheduling/i })).toBeDisabled();
  });

  it("renders a card for each project once data is available", () => {
    mockUseQuery.mockReturnValue({ data: sampleSchedule, isFetching: false, error: null });
    renderSchedulePage();
    expect(screen.getByText("Riverside Complex")).toBeInTheDocument();
    expect(screen.getByText("Liberty Tower")).toBeInTheDocument();
  });

  it("renders worker rows within a project card", () => {
    mockUseQuery.mockReturnValue({ data: sampleSchedule, isFetching: false, error: null });
    renderSchedulePage();
    expect(screen.getByText("Worker 1")).toBeInTheDocument();
  });

  it("shows 'No workers assigned' for projects with an empty worker list", () => {
    mockUseQuery.mockReturnValue({ data: sampleSchedule, isFetching: false, error: null });
    renderSchedulePage();
    expect(screen.getByText(/no workers assigned/i)).toBeInTheDocument();
  });

  it("shows an error banner when the query fails", () => {
    mockUseQuery.mockReturnValue({ data: undefined, isFetching: false, error: new Error("fetch failed") });
    renderSchedulePage();
    expect(screen.getByText(/failed to generate schedule/i)).toBeInTheDocument();
  });

  it("shows an unmet requirements banner when the schedule has gaps", () => {
    const withUnmet = {
      ...sampleSchedule,
      unmet: [{ projectId: "P001", projectName: "Riverside Complex", trade: "painter", hoursShort: 16 }],
    };
    mockUseQuery.mockReturnValue({ data: withUnmet, isFetching: false, error: null });
    renderSchedulePage();
    expect(screen.getByText(/unmet requirements/i)).toBeInTheDocument();
    expect(screen.getByText(/riverside complex.*painter.*16 hrs short/i)).toBeInTheDocument();
  });

  it("calls onLogout when the logout button is clicked", async () => {
    const onLogout = vi.fn();
    render(<SchedulePage email="user@example.com" onLogout={onLogout} />);
    await userEvent.click(screen.getByRole("button", { name: /log out/i }));
    expect(onLogout).toHaveBeenCalledOnce();
  });
});
