import { render, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { ProviderPatientView } from "@/components/provider-patient-view";

const { apiFetchMock } = vi.hoisted(() => ({ apiFetchMock: vi.fn() }));

vi.mock("@/lib/api", () => ({ apiFetch: apiFetchMock, ApiError: class extends Error {} }));

vi.mock("next/navigation", () => ({
  useParams: () => ({ id: "p1" }),
  useRouter: () => ({ back: vi.fn(), replace: vi.fn() }),
}));

const providerPatient = {
  patient: {
    id: "p1",
    phone: "919900000021",
    email: null,
    full_name: "Demo Patient",
    date_of_birth: "1990-01-01",
    sex: "male",
    blood_group: "O+",
    medical_history: {
      allergies: ["Penicillin"],
      conditions: [],
      lifelong_diseases: [],
      past_records: null,
    },
    phone_verified_at: null,
    profile_completed_at: "2026-11-24T09:00:00Z",
    onboarding_required: false,
  },
  grant: {
    id: "g1",
    scopes: ["read", "write"],
    starts_at: "2026-11-24T09:00:00Z",
    expires_at: "2026-11-24T11:00:00Z",
  },
};

describe("ProviderPatientView", () => {
  afterEach(() => {
    apiFetchMock.mockReset();
  });

  it("sets the page title to the patient name", async () => {
    apiFetchMock.mockImplementation((url: string) => {
      if (String(url).includes("/consent/patients/")) return Promise.resolve(providerPatient);
      return Promise.resolve([]);
    });

    render(<ProviderPatientView />);

    await waitFor(() => {
      expect(document.title).toBe("Demo Patient");
    });
  });
});
