import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { LoginPage } from "../LoginPage";

function renderLoginPage(onLogin = vi.fn()) {
  return { onLogin, ...render(<LoginPage onLogin={onLogin} />) };
}

describe("LoginPage", () => {
  it("renders the email input and login button", () => {
    renderLoginPage();
    expect(screen.getByLabelText(/email/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /log in/i })).toBeInTheDocument();
  });

  it("shows an error when submitted with an empty email", async () => {
    renderLoginPage();
    await userEvent.click(screen.getByRole("button", { name: /log in/i }));
    expect(screen.getByText(/valid email/i)).toBeInTheDocument();
  });

  it("shows an error when the email has no @ symbol", async () => {
    renderLoginPage();
    await userEvent.type(screen.getByLabelText(/email/i), "notanemail");
    await userEvent.click(screen.getByRole("button", { name: /log in/i }));
    expect(screen.getByText(/valid email/i)).toBeInTheDocument();
  });

  it("clears the error when the user starts typing after a failed submit", async () => {
    renderLoginPage();
    await userEvent.click(screen.getByRole("button", { name: /log in/i }));
    expect(screen.getByText(/valid email/i)).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText(/email/i), "a");
    expect(screen.queryByText(/valid email/i)).not.toBeInTheDocument();
  });

  it("calls onLogin with the trimmed email on valid submission", async () => {
    const { onLogin } = renderLoginPage();
    await userEvent.type(screen.getByLabelText(/email/i), "  user@example.com  ");
    await userEvent.click(screen.getByRole("button", { name: /log in/i }));
    expect(onLogin).toHaveBeenCalledOnce();
    expect(onLogin).toHaveBeenCalledWith("user@example.com");
  });

  it("does not call onLogin when the email is invalid", async () => {
    const { onLogin } = renderLoginPage();
    await userEvent.type(screen.getByLabelText(/email/i), "bademail");
    await userEvent.click(screen.getByRole("button", { name: /log in/i }));
    expect(onLogin).not.toHaveBeenCalled();
  });
});
