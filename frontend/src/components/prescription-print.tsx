"use client";

import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { apiFetch } from "@/lib/api";
import { formatTime } from "@/lib/format";
import type { Prescription } from "@/lib/types";

type Medication = {
  name?: string;
  dose?: string;
  frequency?: string;
  duration?: string;
  instructions?: string;
};

function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function asText(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function display(value: string | null | undefined): string {
  return value || "—";
}

function doctorName(value: string | null | undefined): string {
  const name = display(value).replace(/^Dr\.?\s+/i, "");
  return name === "—" ? name : `Dr. ${name}`;
}

export function PrescriptionPrint() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const prescriptionId = params.id;
  const [prescription, setPrescription] = useState<Prescription | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;

    apiFetch<Prescription>(`/api/v1/clinical/prescriptions/${prescriptionId}`)
      .then((result) => {
        if (!cancelled) setPrescription(result);
      })
      .catch((loadError: unknown) => {
        if (cancelled) return;
        setError(loadError instanceof Error ? loadError.message : "Failed to load prescription");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [prescriptionId]);

  if (loading) {
    return (
      <main className="page page--narrow">
        <p className="ledger-meta">Loading prescription...</p>
      </main>
    );
  }

  const clinic = prescription?.clinic;
  const doctor = prescription?.doctor;
  const patient = prescription?.patient;

  return (
    <main className="page">
      <div className="page-head no-print">
        <div>
          <h1 className="page-title">Prescription</h1>
          <p className="page-sub">Print or review the issued record.</p>
        </div>
        <div style={{ display: "flex", gap: "0.75rem" }}>
          <button type="button" onClick={() => router.back()} className="btn">
            Back
          </button>
          <button type="button" onClick={() => window.print()} className="btn btn--primary">
            Print prescription
          </button>
        </div>
      </div>

      {error ? <div className="banner banner--error no-print">{error}</div> : null}

      {prescription ? (
        <article className="print-sheet">
          <header
            style={{
              display: "flex",
              flexWrap: "wrap",
              justifyContent: "space-between",
              gap: "2rem",
              borderBottom: "2px solid var(--ink)",
              paddingBottom: "1.25rem",
            }}
          >
            <div>
              <h2 style={{ margin: 0, fontSize: "1.35rem" }}>{display(clinic?.name)}</h2>
              <p className="ledger-meta">{display(clinic?.address)}</p>
              <p className="ledger-code">
                Phone {display(clinic?.phone)} · License {display(clinic?.license_number)}
              </p>
            </div>
            <div style={{ textAlign: "right" }}>
              <h3 className="summary-label" style={{ margin: 0 }}>Prescription</h3>
              <p className="ledger-meta">Issued {formatTime(prescription.issued_at)}</p>
              <p className="ledger-code">{display(prescription.verification_code)}</p>
            </div>
          </header>

          <section style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "2rem", marginTop: "1.5rem" }}>
            <div>
              <h3 className="summary-label">Patient</h3>
              <p className="ledger-title">{display(patient?.full_name)}</p>
              <p className="ledger-meta">
                Age {display(patient?.age === null || patient?.age === undefined ? null : String(patient.age))}
                {" · "}Sex {display(patient?.sex)}
                {" · "}Blood group {display(patient?.blood_group)}
              </p>
              <p className="ledger-code mono">DOB {display(patient?.date_of_birth)}</p>
            </div>
            <div>
              <h3 className="summary-label">Prescriber</h3>
              <p className="ledger-title">{doctorName(doctor?.full_name)}</p>
              <p className="ledger-meta">{display(doctor?.role)} · {display(clinic?.name)}</p>
              <p className="ledger-code mono">{display(doctor?.phone)}</p>
            </div>
          </section>

          {prescription.diagnosis ? (
            <section style={{ marginTop: "1.5rem" }}>
              <h3 className="summary-label">Diagnosis</h3>
              <p>{prescription.diagnosis}</p>
            </section>
          ) : null}

          <section style={{ marginTop: "1.5rem" }}>
            <p style={{ fontSize: "1.6rem", fontFamily: "Georgia, serif", margin: 0 }}>℞</p>
            <h3 className="summary-label">Medications</h3>
            <div className="ledger">
              {asArray(prescription.content.medications).map((item, index) => {
                const medication = item as Medication;
                return (
                  <div key={index} className="ledger-row">
                    <span className="ledger-title">{display(asText(medication.name))}</span>
                    <span className="ledger-meta">
                      {display(asText(medication.dose))} · {display(asText(medication.frequency))}
                    </span>
                    <span className="ledger-code">
                      {display(asText(medication.duration))}
                      {medication.instructions ? ` · ${medication.instructions}` : ""}
                    </span>
                  </div>
                );
              })}
            </div>
          </section>

          <section style={{ marginTop: "1.5rem" }}>
            <h3 className="summary-label">Tests</h3>
            <p className="ledger-meta">
              {asArray(prescription.content.tests).map(asText).filter(Boolean).join(", ") || "None"}
            </p>
          </section>

          <section style={{ marginTop: "1.5rem" }}>
            <h3 className="summary-label">Advice</h3>
            <p className="ledger-meta" style={{ whiteSpace: "pre-wrap" }}>
              {asText(prescription.content.advice) || "—"}
            </p>
          </section>

          <section style={{ marginTop: "1.5rem" }}>
            <h3 className="summary-label">Follow-up</h3>
            <p className="ledger-meta">{asText(prescription.content.follow_up) || "—"}</p>
          </section>

          {prescription.notes ? (
            <section style={{ marginTop: "1.5rem" }}>
              <h3 className="summary-label">Notes</h3>
              <p className="ledger-meta" style={{ whiteSpace: "pre-wrap" }}>
                {prescription.notes}
              </p>
            </section>
          ) : null}

          <footer style={{ marginTop: "3rem", borderTop: "1px solid var(--rule)", paddingTop: "1rem" }}>
            <p className="ledger-code">Verification {display(prescription.verification_code)}</p>
            <p className="ledger-meta">{doctorName(doctor?.full_name)} · {display(clinic?.name)}</p>
          </footer>
        </article>
      ) : null}
    </main>
  );
}
