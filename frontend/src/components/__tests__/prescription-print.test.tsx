import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { PrescriptionPrint } from "@/components/prescription-print";

const { apiFetchMock, backMock } = vi.hoisted(() => ({
  apiFetchMock: vi.fn(),
  backMock: vi.fn(),
}));

vi.mock("@/lib/api", () => ({ apiFetch: apiFetchMock, ApiError: class extends Error {} }));

vi.mock("next/navigation", () => ({
  useParams: () => ({ id: "rx1" }),
  useRouter: () => ({ back: backMock, replace: vi.fn() }),
}));

const prescription = {
  id: "rx1",
  patient_id: "p1",
  visit_id: "v1",
  organization_id: "o1",
  doctor_staff_id: "s1",
  diagnosis: "Migraine",
  content: {
    medications: [
      {
        name: "Paracetamol",
        dose: "500 mg",
        frequency: "BD",
        duration: "5 days",
        instructions: "After food",
      },
    ],
    tests: ["CBC"],
    advice: "Rest",
    follow_up: "Review after 5 days",
  },
  notes: null,
  status: "issued",
  verification_code: "A1B2C3D4",
  issued_at: "2026-11-24T09:05:00Z",
  printed_at: null,
  created_at: "2026-11-24T09:05:00Z",
  doctor: { id: "s1", full_name: "Dr Clinic", role: "doctor", phone: "919900000011" },
  clinic: {
    id: "o1",
    name: "Demo Clinic",
    type: "clinic",
    phone: "919900000001",
    address: "12 Main Street",
    license_number: "CL-1001",
  },
  patient: {
    id: "p1",
    full_name: "Demo Patient",
    phone: "919900000021",
    date_of_birth: "1990-01-01",
    age: 36,
    sex: "male",
    blood_group: "O+",
  },
};

describe("PrescriptionPrint", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    apiFetchMock.mockReset();
    backMock.mockReset();
  });

  it("renders prescriber, clinic, and patient details", async () => {
    apiFetchMock.mockResolvedValue(prescription);
    render(<PrescriptionPrint />);

    expect(await screen.findByText("Demo Patient")).toBeTruthy();
    expect(screen.getAllByText(/Dr\. Clinic/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Demo Clinic/).length).toBeGreaterThan(0);
    expect(screen.getByText(/CL-1001/)).toBeTruthy();
    expect(screen.getByText(/Age 36/)).toBeTruthy();
    expect(screen.getByText(/male/)).toBeTruthy();
    expect(screen.getByText(/O\+/)).toBeTruthy();
    expect(screen.getByText("A1B2C3D4")).toBeTruthy();
  });

  it("prints and goes back", async () => {
    apiFetchMock.mockResolvedValue(prescription);
    const printMock = vi.fn();
    Object.defineProperty(window, "print", { value: printMock, writable: true });
    render(<PrescriptionPrint />);

    fireEvent.click(await screen.findByRole("button", { name: "Print prescription" }));
    fireEvent.click(screen.getByRole("button", { name: "Back" }));

    expect(printMock).toHaveBeenCalled();
    expect(backMock).toHaveBeenCalled();
  });
});
