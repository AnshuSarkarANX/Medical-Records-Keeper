import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { ProviderConsent } from "@/components/provider-consent";

const { apiFetchMock } = vi.hoisted(() => ({ apiFetchMock: vi.fn() }));

vi.mock("@/lib/api", () => ({
  apiFetch: apiFetchMock,
  ApiError: class ApiError extends Error {
    status: number;
    code?: string;

    constructor(message: string, status: number, code?: string) {
      super(message);
      this.status = status;
      this.code = code;
    }
  },
}));

vi.mock("next/link", () => ({
  default: ({ href, children, ...props }: { href: string; children: ReactNode }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

const options = {
  organization_type: "clinic",
  durations: [
    { minutes: 30, label: "30 minutes" },
    { minutes: 60, label: "1 hour" },
  ],
};

const patient = { id: "p1", phone: "919876543210", full_name: "Alice Patient" };

function request(overrides: Record<string, unknown> = {}) {
  return {
    id: "req1",
    patient,
    channels: ["sms"],
    duration_minutes: 60,
    status: "pending",
    created_at: "2026-11-24T09:00:00Z",
    code_sent_at: "2026-11-24T09:00:00Z",
    code_expires_at: "2026-11-24T09:10:00Z",
    approved_at: null,
    demo_code: "123456",
    ...overrides,
  };
}

const activeGrant = {
  id: "g1",
  patient,
  scopes: ["read", "write"],
  starts_at: "2026-11-24T09:00:00Z",
  expires_at: "2026-11-24T11:00:00Z",
  revoked_at: null,
  is_active: true,
  created_at: "2026-11-24T09:00:00Z",
};

function mockApi(requests: unknown[] = [], grants: unknown[] = []) {
  apiFetchMock.mockImplementation((url: string, init?: RequestInit) => {
    if (url === "/api/v1/consent/options") return Promise.resolve(options);
    if (url === "/api/v1/consent/requests" && !init?.method) return Promise.resolve(requests);
    if (url === "/api/v1/consent/grants" && !init?.method) return Promise.resolve(grants);
    if (url.includes("/verify")) return Promise.resolve({ ...activeGrant, id: "g-new" });
    if (url.includes("/revoke")) {
      return Promise.resolve({
        ...activeGrant,
        is_active: false,
        revoked_at: "2026-11-24T09:30:00Z",
      });
    }
    return Promise.resolve({});
  });
}

describe("ProviderConsent", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    apiFetchMock.mockReset();
  });

  it("shows code-sent state only when the API returned code_sent_at", async () => {
    mockApi([
      request(),
      request({ id: "req2", code_sent_at: null, patient: { ...patient, id: "p2" } }),
    ]);
    render(<ProviderConsent />);

    expect(await screen.findByText(/Code sent/)).toBeTruthy();
    expect(screen.getByText(/Code not sent/)).toBeTruthy();
  });

  it("opens only one code modal at a time", async () => {
    mockApi([
      request(),
      request({ id: "req2", patient: { ...patient, id: "p2" } }),
    ]);
    render(<ProviderConsent />);

    const buttons = await screen.findAllByRole("button", { name: "Enter code" });
    fireEvent.click(buttons[0]);
    fireEvent.click(buttons[1]);

    expect(screen.getAllByRole("dialog")).toHaveLength(1);
  });

  it("verifies the code and opens the patient in a new tab", async () => {
    mockApi([request()]);
    const fakeTab = { location: { href: "" }, close: vi.fn() };
    vi.spyOn(window, "open").mockReturnValue(fakeTab as unknown as Window);
    render(<ProviderConsent />);

    fireEvent.click(await screen.findByRole("button", { name: "Enter code" }));
    fireEvent.change(screen.getByPlaceholderText("123456"), {
      target: { value: "123456" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Verify and open patient" }));

    await waitFor(() => {
      expect(
        apiFetchMock.mock.calls.some(
          ([url, init]) =>
            String(url).includes("/api/v1/consent/requests/req1/verify") &&
            init?.method === "POST",
        ),
      ).toBe(true);
    });
    expect(fakeTab.location.href).toBe("/provider/patients/p1");
  });

  it("shows an API error and closes the tab when verification fails", async () => {
    mockApi();
    apiFetchMock.mockImplementation((url: string) => {
      if (url === "/api/v1/consent/options") return Promise.resolve(options);
      if (url === "/api/v1/consent/requests") return Promise.resolve([request()]);
      if (url === "/api/v1/consent/grants") return Promise.resolve([]);
      return Promise.reject(new Error("Invalid consent code"));
    });
    const fakeTab = { location: { href: "" }, close: vi.fn() };
    vi.spyOn(window, "open").mockReturnValue(fakeTab as unknown as Window);
    render(<ProviderConsent />);

    fireEvent.click(await screen.findByRole("button", { name: "Enter code" }));
    fireEvent.change(screen.getByPlaceholderText("123456"), {
      target: { value: "000000" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Verify and open patient" }));

    expect(await screen.findByText("Invalid consent code")).toBeTruthy();
    expect(fakeTab.close).toHaveBeenCalled();
  });

  it("shows one latest card per patient", async () => {
    mockApi(
      [],
      [
        activeGrant,
        { ...activeGrant, id: "g2", expires_at: "2026-11-24T15:00:00Z" },
      ],
    );
    render(<ProviderConsent />);

    expect(await screen.findAllByTestId("grant-card")).toHaveLength(1);
  });

  it("removes patient access", async () => {
    mockApi([], [activeGrant]);
    render(<ProviderConsent />);

    fireEvent.click(await screen.findByRole("button", { name: "Remove" }));

    await waitFor(() => {
      expect(
        apiFetchMock.mock.calls.some(
          ([url, init]) =>
            String(url).includes("/api/v1/consent/grants/g1/revoke") &&
            init?.method === "POST",
        ),
      ).toBe(true);
    });
  });
});
