"use client";

import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { ProviderClinical } from "@/components/provider-clinical";
import { ApiError, apiFetch } from "@/lib/api";
import { formatTime } from "@/lib/format";
import type { ProviderPatient } from "@/lib/types";

export function ProviderPatientView() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const patientId = params.id;
  const [data, setData] = useState<ProviderPatient | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;

    apiFetch<ProviderPatient>(`/api/v1/consent/patients/${patientId}`)
      .then((result) => {
        if (!cancelled) setData(result);
      })
      .catch((loadError: unknown) => {
        if (cancelled) return;
        if (loadError instanceof ApiError && loadError.status === 401) {
          router.replace("/provider/login");
          return;
        }
        if (loadError instanceof ApiError && loadError.status === 403) {
          setError("No active access grant for this patient.");
          return;
        }
        setError(loadError instanceof Error ? loadError.message : "Failed to load patient");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [patientId, router]);

  useEffect(() => {
    if (data?.patient.full_name) {
      document.title = data.patient.full_name;
    }
  }, [data]);

  if (loading) {
    return (
      <main className="page page--narrow">
        <p className="ledger-meta">Loading patient...</p>
      </main>
    );
  }

  return (
    <main className="page">
      {error ? <div className="banner banner--error">{error}</div> : null}

      {data ? (
        <>
          <div className="page-head">
            <div>
              <h1 className="page-title">{data.patient.full_name ?? "Patient record"}</h1>
              <p className="page-sub mono">{data.patient.phone}</p>
              <p className="ledger-meta">Access until {formatTime(data.grant.expires_at)}</p>
            </div>
          </div>

          <div className="summary-strip">
            <div>
              <span className="summary-label">Date of birth</span>
              <span className="summary-value mono" style={{ fontSize: "1.15rem" }}>
                {data.patient.date_of_birth ?? "—"}
              </span>
            </div>
            <div>
              <span className="summary-label">Sex</span>
              <span className="summary-value" style={{ fontSize: "1.15rem" }}>
                {data.patient.sex ?? "—"}
              </span>
            </div>
            <div>
              <span className="summary-label">Blood group</span>
              <span className="summary-value" style={{ fontSize: "1.15rem" }}>
                {data.patient.blood_group ?? "—"}
              </span>
            </div>
          </div>

          <section className="panel">
            <h2 className="panel-title">Medical history</h2>
            <div className="ledger">
              <div className="ledger-head">
                <span>Field</span>
                <span>Value</span>
                <span>Source</span>
              </div>
              <div className="ledger-row">
                <span className="ledger-date">Allergies</span>
                <span className="ledger-meta">
                  {data.patient.medical_history.allergies.join(", ") || "None reported"}
                </span>
                <span className="status">Self</span>
              </div>
              <div className="ledger-row">
                <span className="ledger-date">Conditions</span>
                <span className="ledger-meta">
                  {data.patient.medical_history.conditions.join(", ") || "None reported"}
                </span>
                <span className="status">Self</span>
              </div>
              <div className="ledger-row">
                <span className="ledger-date">Lifelong diseases</span>
                <span className="ledger-meta">
                  {data.patient.medical_history.lifelong_diseases.join(", ") || "None reported"}
                </span>
                <span className="status">Self</span>
              </div>
              <div className="ledger-row">
                <span className="ledger-date">Past records</span>
                <span className="ledger-meta" style={{ whiteSpace: "pre-wrap" }}>
                  {data.patient.medical_history.past_records || "None reported"}
                </span>
                <span className="status">Self</span>
              </div>
            </div>
          </section>

          <ProviderClinical patientId={patientId} />
        </>
      ) : null}
    </main>
  );
}
