"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { PatientHeader } from "@/components/patient-header";
import { PatientRoleNotice } from "@/components/patient-role-notice";
import { ApiError, apiFetch } from "@/lib/api";
import { formatTime } from "@/lib/format";
import type {
  AccessGrant,
  ConsentRequest,
  PatientProfile,
  Prescription,
  Visit,
} from "@/lib/types";

function formatDate(value: string | null): string {
  return value ?? "—";
}

function renderList(values: string[]): string {
  return values.length > 0 ? values.join(", ") : "None reported";
}

export default function PatientDashboardPage() {
  const router = useRouter();
  const [profile, setProfile] = useState<PatientProfile | null>(null);
  const [grants, setGrants] = useState<AccessGrant[]>([]);
  const [requests, setRequests] = useState<ConsentRequest[]>([]);
  const [visits, setVisits] = useState<Visit[]>([]);
  const [prescriptions, setPrescriptions] = useState<Prescription[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [wrongRole, setWrongRole] = useState(false);

  useEffect(() => {
    let cancelled = false;

    apiFetch<PatientProfile>("/api/v1/patients/me")
      .then((data) => {
        if (cancelled) return;
        if (data.onboarding_required) {
          router.replace("/patient/onboarding");
          return;
        }
        setProfile(data);

        Promise.all([
          apiFetch<AccessGrant[]>("/api/v1/consent/my/grants"),
          apiFetch<ConsentRequest[]>("/api/v1/consent/my/requests"),
          apiFetch<Visit[]>("/api/v1/clinical/my/visits"),
          apiFetch<Prescription[]>("/api/v1/clinical/my/prescriptions"),
        ])
          .then(([grantList, requestList, visitList, prescriptionList]) => {
            if (cancelled) return;
            setGrants(grantList);
            setRequests(requestList);
            setVisits(visitList);
            setPrescriptions(prescriptionList);
          })
          .catch(() => {
            // Consent section reports its own load errors.
          });
      })
      .catch((loadError: unknown) => {
        if (cancelled) return;
        if (loadError instanceof ApiError && loadError.status === 401) {
          router.replace("/patient/login");
          return;
        }
        if (
          loadError instanceof ApiError &&
          loadError.status === 403 &&
          loadError.code === "patient_required"
        ) {
          setWrongRole(true);
          return;
        }
        setError(loadError instanceof Error ? loadError.message : "Failed to load profile");
      });

    return () => {
      cancelled = true;
    };
  }, [router]);

  if (wrongRole) {
    return (
      <main className="page page--narrow">
        <PatientRoleNotice />
      </main>
    );
  }

  if (error) {
    return (
      <main className="page page--narrow">
        <div className="banner banner--error">{error}</div>
      </main>
    );
  }

  if (!profile) {
    return (
      <main className="page page--narrow">
        <p className="ledger-meta">Loading profile...</p>
      </main>
    );
  }

  const activeGrants = grants.filter((grant) => grant.is_active && !grant.revoked_at);
  const nextExpiry = activeGrants.length
    ? activeGrants.reduce((earliest, grant) =>
        grant.expires_at < earliest.expires_at ? grant : earliest,
      ).expires_at
    : null;
  const pendingRequests = requests.filter((request) => request.status === "pending").length;
  const latestVisit = visits[0] ?? null;
  const latestPrescription = prescriptions[0] ?? null;
  const latestTests = Array.isArray(latestPrescription?.content.tests)
    ? (latestPrescription?.content.tests as unknown[]).filter(
        (item): item is string => typeof item === "string",
      )
    : [];

  return (
    <main className="page">
      <PatientHeader
        title={profile.full_name ?? "Patient record"}
        subtitle={profile.phone}
        subtitleMono
        showDesktopLogout
      />

      <div className="summary-strip">
        <div>
          <span className="summary-label">Active access</span>
          <span className="summary-value summary-value--mono">{activeGrants.length}</span>
        </div>
        <div>
          <span className="summary-label">Pending requests</span>
          <span className="summary-value summary-value--mono">{pendingRequests}</span>
        </div>
        <div>
          <span className="summary-label">Next expiry</span>
          <span className="summary-value summary-value--mono">{formatTime(nextExpiry)}</span>
        </div>
      </div>

      <section className="panel" id="latest-visit">
        <h2 className="panel-title">Latest visit</h2>
        {latestVisit ? (
          <>
            <div className="ledger">
              <div className="ledger-head">
                <span>When</span>
                <span>Entry</span>
                <span>Status</span>
              </div>
              <div className="ledger-row">
                <span className="ledger-date">{formatTime(latestVisit.visited_at)}</span>
                <div>
                  <div className="ledger-title">
                    {latestVisit.chief_complaint ?? "Visit"}
                  </div>
                  <div className="ledger-meta">{latestVisit.diagnosis ?? "No diagnosis recorded"}</div>
                </div>
                <span className="status status--active">{latestVisit.status}</span>
              </div>
            </div>
          </>
        ) : (
          <p className="ledger-meta">No visits recorded yet.</p>
        )}

        <h3 className="summary-label" style={{ marginTop: "1.5rem" }}>
          Tests on the latest prescription
        </h3>
        {latestPrescription ? (
          <p className="ledger-meta">
            {latestTests.length > 0 ? latestTests.join(", ") : "No tests recorded."}
          </p>
        ) : (
          <p className="ledger-meta">No prescription issued yet.</p>
        )}
      </section>

      <section className="panel">
        <h2 className="panel-title">Record details</h2>
        <div className="ledger">
          <div className="ledger-head">
            <span>Field</span>
            <span>Value</span>
            <span>Source</span>
          </div>
          <div className="ledger-row">
            <span className="ledger-date">Date of birth</span>
            <span className="ledger-meta mono">{formatDate(profile.date_of_birth)}</span>
            <span className="status">Self</span>
          </div>
          <div className="ledger-row">
            <span className="ledger-date">Sex</span>
            <span className="ledger-meta">{profile.sex?.replaceAll("_", " ") ?? "—"}</span>
            <span className="status">Self</span>
          </div>
          <div className="ledger-row">
            <span className="ledger-date">Blood group</span>
            <span className="ledger-meta mono">{profile.blood_group ?? "—"}</span>
            <span className="status">Self</span>
          </div>
          <div className="ledger-row">
            <span className="ledger-date">Allergies</span>
            <span className="ledger-meta">{renderList(profile.medical_history.allergies)}</span>
            <span className="status">Self</span>
          </div>
        </div>
      </section>

    </main>
  );
}
