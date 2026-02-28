import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import App from "../App";

const { mockUseQuery } = vi.hoisted(() => ({
  mockUseQuery: vi.fn(),
}));

vi.mock("../utils/trpc", () => ({
  trpc: {
    schedule: {
      run: {
        useQuery: mockUseQuery,
      },
    },
  },
}));

describe("App", () => {
  beforeEach(() => {
    mockUseQuery.mockReturnValue({ data: undefined, isFetching: false, error: null });
  });

  it("starts on the login page", () => {
    render(<App />);
    expect(screen.getByLabelText(/email/i)).toBeInTheDocument();
  });

  it("navigates to the schedule page after a valid login", async () => {
    render(<App />);
    await userEvent.type(screen.getByLabelText(/email/i), "user@example.com");
    await userEvent.click(screen.getByRole("button", { name: /log in/i }));
    expect(screen.getByRole("button", { name: /auto schedule/i })).toBeInTheDocument();
  });

  it("shows the email on the schedule page after login", async () => {
    render(<App />);
    await userEvent.type(screen.getByLabelText(/email/i), "user@example.com");
    await userEvent.click(screen.getByRole("button", { name: /log in/i }));
    expect(screen.getByText("user@example.com")).toBeInTheDocument();
  });

  it("returns to the login page after logging out", async () => {
    render(<App />);
    await userEvent.type(screen.getByLabelText(/email/i), "user@example.com");
    await userEvent.click(screen.getByRole("button", { name: /log in/i }));
    await userEvent.click(screen.getByRole("button", { name: /log out/i }));
    expect(screen.getByLabelText(/email/i)).toBeInTheDocument();
  });

  it("does not navigate to the schedule page when the email is invalid", async () => {
    render(<App />);
    await userEvent.type(screen.getByLabelText(/email/i), "notvalid");
    await userEvent.click(screen.getByRole("button", { name: /log in/i }));
    expect(screen.queryByRole("button", { name: /auto schedule/i })).not.toBeInTheDocument();
  });
});
