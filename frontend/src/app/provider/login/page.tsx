"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { apiFetch } from "@/lib/api";
import type { AuthResponse, OtpRequestResponse } from "@/lib/types";

export default function ProviderLoginPage() {
  const router = useRouter();
  const [step, setStep] = useState<"phone" | "code">("phone");
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [demoCode, setDemoCode] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function requestCode(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);

    try {
      const result = await apiFetch<OtpRequestResponse>("/api/v1/auth/otp/request", {
        method: "POST",
        body: JSON.stringify({ phone, purpose: "staff_login" }),
      });
      setDemoCode(result.demo_code);
      setStep("code");
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Failed to send code");
    } finally {
      setBusy(false);
    }
  }

  async function verifyCode(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);

    try {
      await apiFetch<AuthResponse>("/api/v1/auth/otp/verify", {
        method: "POST",
        body: JSON.stringify({ phone, purpose: "staff_login", code }),
      });

      setStep("phone");
      setPhone("");
      setCode("");
      setDemoCode(null);
      setError(null);
      setBusy(false);

      router.replace("/provider");
      router.refresh();
    } catch (verifyError) {
      setError(verifyError instanceof Error ? verifyError.message : "Failed to verify code");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="page page--narrow page--center">
      <div className="page-head">
        <div>
          <h1 className="page-title">Provider staff login</h1>
          <p className="page-sub">Use the phone number registered by your organization.</p>
        </div>
      </div>

      <div className="banner">Demo mode — the code is shown on this page.</div>
      {error ? <div className="banner banner--error">{error}</div> : null}

      <form onSubmit={step === "phone" ? requestCode : verifyCode} className="panel">
        {step === "phone" ? (
          <>
            <label className="field">
              <span className="field-label">Phone number</span>
              <input
                className="input"
                id="phone"
                name="phone"
                type="tel"
                required
                value={phone}
                onChange={(event) => setPhone(event.target.value)}
                placeholder="919876543210"
              />
            </label>
            <button type="submit" disabled={busy} className="btn btn--primary">
              {busy ? "Sending" : "Send code"}
            </button>
            <p className="ledger-meta" style={{ marginTop: "1.25rem" }}>
              New organization? <Link className="link" href="/provider/register">Register</Link>
            </p>
          </>
        ) : (
          <>
            {demoCode ? (
              <div className="ledger" style={{ marginBottom: "1.5rem" }}>
                <div className="ledger-head">
                  <span>Demo code</span>
                  <span>Expires</span>
                  <span>Channel</span>
                </div>
                <div className="ledger-row">
                  <span className="ledger-code" data-testid="demo-code">
                    {demoCode}
                  </span>
                  <span className="ledger-meta">5 minutes</span>
                  <span className="status status--pending">SMS</span>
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
                {busy ? "Verifying" : "Verify and continue"}
              </button>
              <button
                type="button"
                className="btn"
                onClick={() => {
                  setStep("phone");
                  setCode("");
                  setDemoCode(null);
                  setError(null);
                }}
              >
                Use another number
              </button>
            </div>
          </>
        )}
      </form>
    </main>
  );
}
