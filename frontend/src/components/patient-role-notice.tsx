"use client";

import { apiFetch } from "@/lib/api";

export function PatientRoleNotice() {
  async function logout() {
    try {
      await apiFetch("/api/v1/auth/logout", { method: "POST" });
    } finally {
      window.location.replace("/patient/login");
    }
  }

  return (
    <div className="banner">
      <p className="ledger-title">You are signed in as staff in this browser.</p>
      <p className="ledger-meta">
        The patient portal needs a patient session. Use a separate browser profile, or log out
        and sign in as a patient.
      </p>
      <button
        type="button"
        onClick={() => void logout()}
        className="btn"
        style={{ marginTop: "1rem" }}
      >
        Log out and sign in as patient
      </button>
    </div>
  );
}
