"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import { apiFetch } from "@/lib/api";
import { formatTime } from "@/lib/format";
import type { Prescription, Visit } from "@/lib/types";

const DEFAULT_CONTENT = JSON.stringify(
  {
    medications: [
      { name: "", dose: "", frequency: "", duration: "", instructions: "" },
    ],
    tests: [],
    advice: "",
    follow_up: "",
  },
  null,
  2,
);

async function fetchClinicalData(patientId: string): Promise<[Visit[], Prescription[]]> {
  return Promise.all([
    apiFetch<Visit[]>(`/api/v1/clinical/patients/${patientId}/visits`),
    apiFetch<Prescription[]>(`/api/v1/clinical/patients/${patientId}/prescriptions`),
  ]);
}

export function ProviderClinical({ patientId }: { patientId: string }) {
  const [visits, setVisits] = useState<Visit[]>([]);
  const [prescriptions, setPrescriptions] = useState<Prescription[]>([]);
  const [visitForm, setVisitForm] = useState({
    chiefComplaint: "",
    diagnosis: "",
    notes: "",
    vitals: "",
  });
  const [prescriptionForm, setPrescriptionForm] = useState({
    visitId: "",
    content: DEFAULT_CONTENT,
    diagnosis: "",
  });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;

    fetchClinicalData(patientId)
      .then(([visitList, prescriptionList]) => {
        if (cancelled) return;
        setVisits(visitList);
        setPrescriptions(prescriptionList);
        setPrescriptionForm((current) => ({
          ...current,
          visitId: current.visitId || visitList[0]?.id || "",
        }));
      })
      .catch((loadError: unknown) => {
        if (cancelled) return;
        setError(loadError instanceof Error ? loadError.message : "Failed to load records");
      });

    return () => {
      cancelled = true;
    };
  }, [patientId]);

  async function refresh() {
    const [visitList, prescriptionList] = await fetchClinicalData(patientId);
    setVisits(visitList);
    setPrescriptions(prescriptionList);
    setPrescriptionForm((current) => ({
      ...current,
      visitId: current.visitId || visitList[0]?.id || "",
    }));
  }

  async function createVisit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);

    try {
      let vitals: Record<string, unknown> | null = null;
      if (visitForm.vitals.trim()) {
        vitals = JSON.parse(visitForm.vitals) as Record<string, unknown>;
      }

      await apiFetch("/api/v1/clinical/visits", {
        method: "POST",
        body: JSON.stringify({
          patient_id: patientId,
          chief_complaint: visitForm.chiefComplaint || null,
          diagnosis: visitForm.diagnosis || null,
          notes: visitForm.notes || null,
          vitals,
        }),
      });
      setVisitForm({ chiefComplaint: "", diagnosis: "", notes: "", vitals: "" });
      await refresh();
    } catch (createError) {
      setError(createError instanceof Error ? createError.message : "Failed to create visit");
    } finally {
      setBusy(false);
    }
  }

  async function createPrescription(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);

    try {
      const content = JSON.parse(prescriptionForm.content) as Record<string, unknown>;
      await apiFetch("/api/v1/clinical/prescriptions", {
        method: "POST",
        body: JSON.stringify({
          visit_id: prescriptionForm.visitId,
          content,
          diagnosis: prescriptionForm.diagnosis || null,
        }),
      });
      await refresh();
    } catch (createError) {
      setError(
        createError instanceof Error ? createError.message : "Failed to issue prescription",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="panel">
      <h2 className="panel-title">Visits and prescriptions</h2>
      {error ? <div className="banner banner--error">{error}</div> : null}

      <h3 className="summary-label" style={{ marginTop: "1.5rem" }}>New visit</h3>
      <form onSubmit={createVisit} style={{ marginTop: "0.75rem" }}>
        <label className="field">
          <span className="field-label">Chief complaint</span>
          <input
            className="input"
            value={visitForm.chiefComplaint}
            onChange={(event) =>
              setVisitForm((current) => ({ ...current, chiefComplaint: event.target.value }))
            }
          />
        </label>
        <label className="field">
          <span className="field-label">Diagnosis</span>
          <input
            className="input"
            value={visitForm.diagnosis}
            onChange={(event) =>
              setVisitForm((current) => ({ ...current, diagnosis: event.target.value }))
            }
          />
        </label>
        <label className="field">
          <span className="field-label">Notes</span>
          <input
            className="input"
            value={visitForm.notes}
            onChange={(event) =>
              setVisitForm((current) => ({ ...current, notes: event.target.value }))
            }
          />
        </label>
        <label className="field">
          <span className="field-label">Vitals (optional JSON)</span>
          <input
            className="input mono"
            value={visitForm.vitals}
            onChange={(event) =>
              setVisitForm((current) => ({ ...current, vitals: event.target.value }))
            }
            placeholder='{"bp":"120/80"}'
          />
        </label>
        <button type="submit" disabled={busy} className="btn btn--primary">
          {busy ? "Saving" : "Add visit"}
        </button>
      </form>

      <h3 className="summary-label" style={{ marginTop: "2rem" }}>New prescription</h3>
      <form onSubmit={createPrescription} style={{ marginTop: "0.75rem" }}>
        <label className="field">
          <span className="field-label">Visit</span>
          <select
            className="select"
            required
            value={prescriptionForm.visitId}
            onChange={(event) =>
              setPrescriptionForm((current) => ({ ...current, visitId: event.target.value }))
            }
          >
            <option value="">Select visit</option>
            {visits.map((visit) => (
              <option key={visit.id} value={visit.id}>
                {formatTime(visit.visited_at)} — {visit.chief_complaint ?? "Visit"}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span className="field-label">Diagnosis (optional)</span>
          <input
            className="input"
            value={prescriptionForm.diagnosis}
            onChange={(event) =>
              setPrescriptionForm((current) => ({ ...current, diagnosis: event.target.value }))
            }
          />
        </label>
        <label className="field">
          <span className="field-label">Prescription content (JSON)</span>
          <textarea
            className="textarea mono"
            required
            rows={8}
            value={prescriptionForm.content}
            onChange={(event) =>
              setPrescriptionForm((current) => ({ ...current, content: event.target.value }))
            }
          />
        </label>
        <button
          type="submit"
          disabled={busy || !prescriptionForm.visitId}
          className="btn btn--primary"
        >
          {busy ? "Issuing" : "Issue prescription"}
        </button>
      </form>

      <h3 className="summary-label" style={{ marginTop: "2rem" }}>Recorded visits</h3>
      {visits.length === 0 ? (
        <p className="ledger-meta">No visits yet.</p>
      ) : (
        <div className="ledger">
          {visits.map((visit) => (
            <div key={visit.id} className="ledger-row">
              <span className="ledger-date">{formatTime(visit.visited_at)}</span>
              <div>
                <div className="ledger-title">{visit.chief_complaint ?? "Visit"}</div>
                <div className="ledger-meta">{visit.diagnosis ?? "No diagnosis"}</div>
              </div>
              <span className="status">{visit.status}</span>
            </div>
          ))}
        </div>
      )}

      <h3 className="summary-label" style={{ marginTop: "2rem" }}>Issued prescriptions</h3>
      {prescriptions.length === 0 ? (
        <p className="ledger-meta">No prescriptions yet.</p>
      ) : (
        <div className="ledger">
          {prescriptions.map((prescription) => (
            <div key={prescription.id} className="ledger-row">
              <span className="ledger-code">{formatTime(prescription.issued_at)}</span>
              <div>
                <div className="ledger-title mono">{prescription.verification_code}</div>
                <div className="ledger-meta">{prescription.diagnosis ?? "Prescription"}</div>
              </div>
              <div className="ledger-actions">
                <Link
                  className="link"
                  href={`/prescriptions/${prescription.id}/print`}
                >
                  Print
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
