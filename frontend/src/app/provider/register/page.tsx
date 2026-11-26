"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { apiFetch } from "@/lib/api";
import type { OtpRequestResponse, ProviderSignupResponse } from "@/lib/types";

type OrganizationType = "clinic" | "hospital" | "diagnostic_center";

type FormState = {
  name: string;
  type: OrganizationType;
  ownerName: string;
  phone: string;
};

const initialForm: FormState = {
  name: "",
  type: "clinic",
  ownerName: "",
  phone: "",
};

export default function ProviderRegisterPage() {
  const router = useRouter();
  const [step, setStep] = useState<"details" | "code">("details");
  const [form, setForm] = useState<FormState>(initialForm);
  const [code, setCode] = useState("");
  const [demoCode, setDemoCode] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  function update<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  async function requestCode(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);

    try {
      const result = await apiFetch<OtpRequestResponse>("/api/v1/auth/otp/request", {
        method: "POST",
        body: JSON.stringify({ phone: form.phone, purpose: "org_signup" }),
      });
      setDemoCode(result.demo_code);
      setStep("code");
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Failed to send code");
    } finally {
      setBusy(false);
    }
  }

  async function signup(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);

    try {
      await apiFetch<ProviderSignupResponse>("/api/v1/organizations/signup", {
        method: "POST",
        body: JSON.stringify({
          name: form.name,
          type: form.type,
          owner_phone: form.phone,
          owner_full_name: form.ownerName.trim() || null,
          code,
        }),
      });

      setStep("details");
      setCode("");
      setDemoCode(null);
      setForm(initialForm);

      router.replace("/provider");
      router.refresh();
    } catch (signupError) {
      setError(signupError instanceof Error ? signupError.message : "Failed to create organization");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="page page--narrow page--center">
      <div className="page-head">
        <div>
          <h1 className="page-title">Register your organization</h1>
          <p className="page-sub">Open a clinic, hospital, or diagnostic center record.</p>
        </div>
      </div>

      {error ? <div className="banner banner--error">{error}</div> : null}

      <form onSubmit={step === "details" ? requestCode : signup} className="panel">
        {step === "details" ? (
          <>
            <label className="field">
              <span className="field-label">Organization name</span>
              <input
                className="input"
                required
                minLength={2}
                maxLength={200}
                value={form.name}
                onChange={(event) => update("name", event.target.value)}
                placeholder="City Health Clinic"
              />
            </label>
            <label className="field">
              <span className="field-label">Organization type</span>
              <select
                className="select"
                required
                value={form.type}
                onChange={(event) => update("type", event.target.value as OrganizationType)}
              >
                <option value="clinic">Clinic</option>
                <option value="hospital">Hospital</option>
                <option value="diagnostic_center">Diagnostic center</option>
              </select>
            </label>
            <label className="field">
              <span className="field-label">Owner name (optional)</span>
              <input
                className="input"
                minLength={2}
                maxLength={200}
                value={form.ownerName}
                onChange={(event) => update("ownerName", event.target.value)}
                placeholder="Dr. Asha Rao"
              />
            </label>
            <label className="field">
              <span className="field-label">Owner phone</span>
              <input
                className="input"
                required
                type="tel"
                value={form.phone}
                onChange={(event) => update("phone", event.target.value)}
                placeholder="919876543210"
              />
            </label>
            <button type="submit" disabled={busy} className="btn btn--primary">
              {busy ? "Sending" : "Send verification code"}
            </button>
            <p className="ledger-meta" style={{ marginTop: "1.25rem" }}>
              Already registered? <Link className="link" href="/provider/login">Staff login</Link>
            </p>
          </>
        ) : (
          <>
            {demoCode ? (
              <div className="ledger" style={{ marginBottom: "1.5rem" }}>
                <div className="ledger-head">
                  <span>Demo code</span>
                  <span>Expires</span>
                  <span>Owner</span>
                </div>
                <div className="ledger-row">
                  <span className="ledger-code" data-testid="demo-code">
                    {demoCode}
                  </span>
                  <span className="ledger-meta">10 minutes</span>
                  <span className="ledger-meta">{form.ownerName || form.phone}</span>
                </div>
              </div>
            ) : null}
            <label className="field">
              <span className="field-label">Verification code</span>
              <input
                className="input mono"
                inputMode="numeric"
                pattern="[0-9]{6}"
                maxLength={6}
                required
                value={code}
                onChange={(event) => setCode(event.target.value)}
                placeholder="123456"
              />
            </label>
            <div className="ledger-actions" style={{ justifyContent: "flex-start" }}>
              <button type="submit" disabled={busy} className="btn btn--primary">
                {busy ? "Creating" : "Verify and create organization"}
              </button>
              <button
                type="button"
                className="btn"
                onClick={() => {
                  setStep("details");
                  setCode("");
                  setDemoCode(null);
                  setError(null);
                }}
              >
                Back to details
              </button>
            </div>
          </>
        )}
      </form>
    </main>
  );
}
