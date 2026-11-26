"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { PatientRoleNotice } from "@/components/patient-role-notice";
import { ApiError, apiFetch } from "@/lib/api";
import type { PatientProfile } from "@/lib/types";

type FormState = {
  fullName: string;
  dateOfBirth: string;
  sex: string;
  bloodGroup: string;
  email: string;
  allergies: string;
  conditions: string;
  lifelongDiseases: string;
  pastRecords: string;
};

const initialForm: FormState = {
  fullName: "",
  dateOfBirth: "",
  sex: "",
  bloodGroup: "",
  email: "",
  allergies: "",
  conditions: "",
  lifelongDiseases: "",
  pastRecords: "",
};

function splitList(value: string): string[] {
  return value
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}

export default function PatientOnboardingPage() {
  const router = useRouter();
  const [form, setForm] = useState<FormState>(initialForm);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [wrongRole, setWrongRole] = useState(false);

  useEffect(() => {
    let cancelled = false;

    apiFetch<PatientProfile>("/api/v1/patients/me")
      .then((profile) => {
        if (cancelled) return;
        if (!profile.onboarding_required) {
          router.replace("/patient");
          return;
        }
        setForm({
          fullName: profile.full_name ?? "",
          dateOfBirth: profile.date_of_birth ?? "",
          sex: profile.sex ?? "",
          bloodGroup: profile.blood_group ?? "",
          email: profile.email ?? "",
          allergies: profile.medical_history.allergies.join(", "),
          conditions: profile.medical_history.conditions.join(", "),
          lifelongDiseases: profile.medical_history.lifelong_diseases.join(", "),
          pastRecords: profile.medical_history.past_records ?? "",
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
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [router]);

  function update<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);

    try {
      await apiFetch<PatientProfile>("/api/v1/patients/me", {
        method: "PUT",
        body: JSON.stringify({
          full_name: form.fullName,
          date_of_birth: form.dateOfBirth,
          sex: form.sex,
          blood_group: form.bloodGroup,
          email: form.email.trim() || null,
          medical_history: {
            allergies: splitList(form.allergies),
            conditions: splitList(form.conditions),
            lifelong_diseases: splitList(form.lifelongDiseases),
            past_records: form.pastRecords.trim() || null,
          },
        }),
      });

      setForm(initialForm);
      router.replace("/patient");
      router.refresh();
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "Failed to save profile");
    } finally {
      setBusy(false);
    }
  }

  if (wrongRole) {
    return (
      <main className="page page--narrow">
        <PatientRoleNotice />
      </main>
    );
  }

  if (loading) {
    return (
      <main className="page page--narrow">
        <p className="ledger-meta">Loading profile...</p>
      </main>
    );
  }

  return (
    <main className="page page--narrow">
      <div className="page-head">
        <div>
          <h1 className="page-title">Complete your profile</h1>
          <p className="page-sub">The essentials first. History can be refined later.</p>
        </div>
      </div>

      {error ? <div className="banner banner--error">{error}</div> : null}

      <form onSubmit={submit}>
        <section className="panel">
          <h2 className="panel-title">Identity</h2>
          <label className="field">
            <span className="field-label">Full name</span>
            <input
              className="input"
              required
              minLength={2}
              maxLength={200}
              value={form.fullName}
              onChange={(event) => update("fullName", event.target.value)}
            />
          </label>
          <label className="field">
            <span className="field-label">Date of birth</span>
            <input
              className="input"
              required
              type="date"
              value={form.dateOfBirth}
              onChange={(event) => update("dateOfBirth", event.target.value)}
            />
          </label>
          <label className="field">
            <span className="field-label">Sex</span>
            <select
              className="select"
              required
              value={form.sex}
              onChange={(event) => update("sex", event.target.value)}
            >
              <option value="">Select</option>
              <option value="male">Male</option>
              <option value="female">Female</option>
              <option value="other">Other</option>
              <option value="prefer_not_to_say">Prefer not to say</option>
            </select>
          </label>
          <label className="field">
            <span className="field-label">Blood group</span>
            <select
              className="select"
              required
              value={form.bloodGroup}
              onChange={(event) => update("bloodGroup", event.target.value)}
            >
              <option value="">Select</option>
              {["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-", "unknown"].map((group) => (
                <option key={group} value={group}>
                  {group}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span className="field-label">Email (optional)</span>
            <input
              className="input"
              type="email"
              value={form.email}
              onChange={(event) => update("email", event.target.value)}
            />
          </label>
        </section>

        <section className="panel">
          <h2 className="panel-title">Medical history</h2>
          <p className="ledger-meta">Separate multiple items with commas.</p>
          <label className="field">
            <span className="field-label">Allergies</span>
            <input
              className="input"
              value={form.allergies}
              onChange={(event) => update("allergies", event.target.value)}
              placeholder="Penicillin, peanuts"
            />
          </label>
          <label className="field">
            <span className="field-label">Conditions</span>
            <input
              className="input"
              value={form.conditions}
              onChange={(event) => update("conditions", event.target.value)}
              placeholder="Asthma, hypertension"
            />
          </label>
          <label className="field">
            <span className="field-label">Lifelong diseases</span>
            <input
              className="input"
              value={form.lifelongDiseases}
              onChange={(event) => update("lifelongDiseases", event.target.value)}
              placeholder="Diabetes"
            />
          </label>
          <label className="field">
            <span className="field-label">Past records and notes</span>
            <textarea
              className="textarea"
              rows={4}
              value={form.pastRecords}
              onChange={(event) => update("pastRecords", event.target.value)}
            />
          </label>
        </section>

        <button type="submit" disabled={busy} className="btn btn--primary">
          {busy ? "Saving" : "Save profile"}
        </button>
      </form>
    </main>
  );
}
