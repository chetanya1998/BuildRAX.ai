import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { SignInClient } from "./sign-in-client";

const auth = vi.hoisted(() => ({ signInWithOtp: vi.fn(), verifyOtp: vi.fn() }));
vi.mock("@/lib/supabase/client", () => ({ createSupabaseBrowserClient: () => ({ auth }) }));
vi.mock("@/components/landing/landing-header", () => ({ LandingHeader: () => null }));

afterEach(() => { cleanup(); vi.resetAllMocks(); });

it("requests a code for existing or new accounts and accepts pasted digits", async () => {
  auth.signInWithOtp.mockResolvedValue({ error: null });
  auth.verifyOtp.mockResolvedValue({ data: { session: null }, error: { status: 403 } });
  render(<SignInClient nextPath="/draft/sample?migrate=1" configured />);
  expect(screen.queryByRole("button", { name: /Google|GitHub/ })).not.toBeInTheDocument();
  fireEvent.change(screen.getByLabelText("Email address"), { target: { value: "test@example.com" } });
  fireEvent.click(screen.getByRole("button", { name: "Email me a sign-in link or code" }));
  const code = await screen.findByLabelText("Verification code");
  expect(auth.signInWithOtp).toHaveBeenCalledWith(expect.objectContaining({
    email: "test@example.com",
    options: { shouldCreateUser: true, emailRedirectTo: expect.stringContaining("/auth/callback?next=%2Fdraft%2Fsample%3Fmigrate%3D1"), captchaToken: undefined },
  }));
  expect(screen.queryByText(/confirmation link/i)).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: /Resend in/ })).toBeDisabled();
  expect(screen.getByRole("link", { name: "Continue without signing in" })).toHaveAttribute("href", "/draft/sample");
  fireEvent.change(code, { target: { value: "001 234" } });
  fireEvent.click(screen.getByRole("button", { name: "Verify and continue" }));
  await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("incorrect or expired"));
  expect(auth.verifyOtp).toHaveBeenCalledWith({ email: "test@example.com", token: "001234", type: "email" });
  fireEvent.click(screen.getByRole("button", { name: "Change email" }));
  expect(screen.getByLabelText("Email address")).toBeVisible();
});

it("handles an email delivery quota without promising a one-minute reset", async () => {
  auth.signInWithOtp.mockResolvedValueOnce({ error: { code: "over_email_send_rate_limit", status: 429 } });
  render(<SignInClient nextPath="/draft/sample?migrate=1" configured />);
  fireEvent.change(screen.getByLabelText("Email address"), { target: { value: "test@example.com" } });
  fireEvent.click(screen.getByRole("button", { name: "Email me a sign-in link or code" }));
  await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("Email delivery has reached its limit"));
  expect(screen.queryByRole("button", { name: /Send a code in/ })).not.toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Continue without signing in" })).toHaveAttribute("href", "/draft/sample");
});

it("explains when the local app has no authentication settings", () => {
  render(<SignInClient nextPath="/dashboard" configured={false} />);
  expect(screen.getByRole("button", { name: "Email me a sign-in link or code" })).toBeDisabled();
  expect(screen.getByRole("status")).toHaveTextContent("continue as a guest");
});

it("distinguishes a restricted sender from an unavailable connection", async () => {
  auth.signInWithOtp.mockResolvedValueOnce({ error: { code: "email_address_not_authorized", status: 400 } })
    .mockRejectedValueOnce(new TypeError("Network unavailable"));
  render(<SignInClient nextPath="/dashboard" configured />);
  fireEvent.change(screen.getByLabelText("Email address"), { target: { value: "test@example.com" } });
  fireEvent.click(screen.getByRole("button", { name: "Email me a sign-in link or code" }));
  await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("approved addresses"));
  fireEvent.click(screen.getByRole("button", { name: "Email me a sign-in link or code" }));
  await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("couldn’t connect"));
});
