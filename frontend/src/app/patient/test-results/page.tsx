"use client";

import { useEffect, useState } from "react";

import { PatientHeader } from "@/components/patient-header";
import { apiFetch } from "@/lib/api";
import { formatTime } from "@/lib/format";
import type { Prescription } from "@/lib/types";

export default function PatientTestResultsPage() {
  const [prescriptions, setPrescriptions] = useState<Prescription[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    apiFetch<Prescription[]>("/api/v1/clinical/my/prescriptions")
      .then((data) => {
        if (!cancelled) setPrescriptions(data);
      })
      .catch((loadError: unknown) => {
        if (cancelled) return;
        setError(loadError instanceof Error ? loadError.message : "Failed to load tests");
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const rows = prescriptions.flatMap((prescription) => {
    const tests = Array.isArray(prescription.content.tests)
      ? (prescription.content.tests as unknown[]).filter(
          (item): item is string => typeof item === "string",
        )
      : [];
    return tests.map((test) => ({ prescription, test }));
  });

  return (
    <main className="page">
      <PatientHeader
        title="Test results"
        subtitle="Tests noted on your prescriptions, in ledger order."
      />

      {error ? <div className="banner banner--error">{error}</div> : null}

      <section className="panel">
        <h2 className="panel-title">Tests on record</h2>
        {rows.length === 0 ? (
          <p className="ledger-meta">No tests have been noted on a prescription yet.</p>
        ) : (
          <div className="ledger">
            <div className="ledger-head">
              <span>Issued</span>
              <span>Test</span>
              <span>Prescription</span>
            </div>
            {rows.map((row, index) => (
              <div key={`${row.prescription.id}-${index}`} className="ledger-row">
                <span className="ledger-date">{formatTime(row.prescription.issued_at)}</span>
                <div className="ledger-title">{row.test}</div>
                <span className="ledger-code">{row.prescription.verification_code}</span>
              </div>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}
