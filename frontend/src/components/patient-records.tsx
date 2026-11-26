"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import { apiFetch } from "@/lib/api";
import { formatTime } from "@/lib/format";
import type { Prescription, Visit } from "@/lib/types";

async function fetchRecords(): Promise<[Visit[], Prescription[]]> {
  return Promise.all([
    apiFetch<Visit[]>("/api/v1/clinical/my/visits"),
    apiFetch<Prescription[]>("/api/v1/clinical/my/prescriptions"),
  ]);
}

export function PatientRecords() {
  const [visits, setVisits] = useState<Visit[]>([]);
  const [prescriptions, setPrescriptions] = useState<Prescription[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    fetchRecords()
      .then(([visitList, prescriptionList]) => {
        if (cancelled) return;
        setVisits(visitList);
        setPrescriptions(prescriptionList);
      })
      .catch((loadError: unknown) => {
        if (cancelled) return;
        setError(loadError instanceof Error ? loadError.message : "Failed to load records");
      });

    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <section className="panel" id="prescriptions">
      <h2 className="panel-title">Visits and prescriptions</h2>
      {error ? <div className="banner banner--error">{error}</div> : null}

      <h3 className="summary-label" style={{ marginTop: "1.5rem" }}>Visits</h3>
      {visits.length === 0 ? (
        <p className="ledger-meta">No visits recorded yet.</p>
      ) : (
        <div className="ledger">
          {visits.map((visit) => (
            <div key={visit.id} className="ledger-row" data-testid="patient-visit-row">
              <span className="ledger-date">{formatTime(visit.visited_at)}</span>
              <div>
                <div className="ledger-title">{visit.chief_complaint ?? "Visit"}</div>
                <div className="ledger-meta">{visit.diagnosis ?? "No diagnosis recorded"}</div>
              </div>
              <span className="status">{visit.status}</span>
            </div>
          ))}
        </div>
      )}

      <h3 className="summary-label" style={{ marginTop: "2rem" }}>Prescriptions</h3>
      {prescriptions.length === 0 ? (
        <p className="ledger-meta">No prescriptions issued yet.</p>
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
