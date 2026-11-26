import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { PatientConsent } from "@/components/patient-consent";

const { apiFetchMock } = vi.hoisted(() => ({ apiFetchMock: vi.fn() }));

vi.mock("@/lib/api", () => ({ apiFetch: apiFetchMock, ApiError: class extends Error {} }));

vi.mock("next/link", () => ({
  default: ({ href, children }: { href: string; children: ReactNode }) => (
    <a href={href}>{children}</a>
  ),
}));

const pendingRequest = {
  id: "req1",
  organization: { id: "o1", name: "Demo Clinic", type: "clinic" },
  channels: ["sms"],
  duration_minutes: 60,
  status: "pending",
  created_at: "2026-11-24T09:00:00Z",
  code_sent_at: "2026-11-24T09:00:00Z",
  code_expires_at: "2026-11-24T09:10:00Z",
  approved_at: null,
};

const activeGrant = {
  id: "g1",
  organization: { id: "o1", name: "Demo Clinic", type: "clinic" },
  scopes: ["read", "write"],
  starts_at: "2026-11-24T09:00:00Z",
  expires_at: "2026-11-24T11:00:00Z",
  revoked_at: null,
  is_active: true,
  created_at: "2026-11-24T09:00:00Z",
};

function mockApi() {
  apiFetchMock.mockImplementation((url: string) => {
    if (url === "/api/v1/consent/my/requests") return Promise.resolve([pendingRequest]);
    if (url === "/api/v1/consent/my/grants") return Promise.resolve([activeGrant]);
    return Promise.resolve({});
  });
}

describe("PatientConsent", () => {
  afterEach(() => {
    apiFetchMock.mockReset();
  });

  it("approves a request with the entered code", async () => {
    mockApi();
    render(<PatientConsent />);

    fireEvent.change(await screen.findByPlaceholderText("6-digit code"), {
      target: { value: "123456" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Approve" }));

    await waitFor(() => {
      expect(
        apiFetchMock.mock.calls.some(
          ([url, init]) =>
            String(url).includes("/my/requests/req1/approve") &&
            JSON.parse(String(init?.body)).code === "123456",
        ),
      ).toBe(true);
    });
  });

  it("revokes an active grant", async () => {
    mockApi();
    render(<PatientConsent />);

    fireEvent.click(await screen.findByRole("button", { name: "Revoke" }));

    await waitFor(() => {
      expect(
        apiFetchMock.mock.calls.some(([url, init]) =>
          String(url).includes("/my/grants/g1/revoke") && init?.method === "POST",
        ),
      ).toBe(true);
    });
  });
});
