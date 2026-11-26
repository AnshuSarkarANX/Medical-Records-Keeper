"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";

import { apiFetch } from "@/lib/api";
import { formatTime } from "@/lib/format";
import type { AccessGrant, ConsentOptions, ConsentRequest } from "@/lib/types";

async function fetchConsentData(): Promise<[ConsentOptions, ConsentRequest[], AccessGrant[]]> {
  return Promise.all([
    apiFetch<ConsentOptions>("/api/v1/consent/options"),
    apiFetch<ConsentRequest[]>("/api/v1/consent/requests"),
    apiFetch<AccessGrant[]>("/api/v1/consent/grants"),
  ]);
}

function statusClass(status: string): string {
  if (status === "approved") return "status status--active";
  if (status === "pending") return "status status--pending";
  if (status === "expired" || status === "revoked") return "status status--expired";
  return "status";
}

export function ProviderConsent() {
  const [options, setOptions] = useState<ConsentOptions | null>(null);
  const [requests, setRequests] = useState<ConsentRequest[]>([]);
  const [grants, setGrants] = useState<AccessGrant[]>([]);
  const [patientPhone, setPatientPhone] = useState("");
  const [channels, setChannels] = useState({ sms: true, email: false });
  const [duration, setDuration] = useState(0);
  const [demoCode, setDemoCode] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [activeRequest, setActiveRequest] = useState<ConsentRequest | null>(null);
  const [verifyCode, setVerifyCode] = useState("");
  const [verifyError, setVerifyError] = useState<string | null>(null);
  const [verifying, setVerifying] = useState(false);
  const patientTabRef = useRef<Window | null>(null);

  useEffect(() => {
    let cancelled = false;

    fetchConsentData()
      .then(([optionsData, requestList, grantList]) => {
        if (cancelled) return;
        setOptions(optionsData);
        setRequests(requestList);
        setGrants(grantList);
        setDuration((current) => current || optionsData.durations[0]?.minutes || 0);
        setError(null);
      })
      .catch((loadError: unknown) => {
        if (cancelled) return;
        setError(loadError instanceof Error ? loadError.message : "Failed to load consent data");
      });

    return () => {
      cancelled = true;
    };
  }, []);

  async function refresh() {
    try {
      const [optionsData, requestList, grantList] = await fetchConsentData();
      setOptions(optionsData);
      setRequests(requestList);
      setGrants(grantList);
      setDuration((current) => current || optionsData.durations[0]?.minutes || 0);
      setError(null);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Failed to load consent data");
    }
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    const selected = [
      channels.sms ? "sms" : null,
      channels.email ? "email" : null,
    ].filter((channel): channel is string => channel !== null);

    setBusy(true);
    setError(null);
    setDemoCode(null);

    try {
      const created = await apiFetch<ConsentRequest>("/api/v1/consent/requests", {
        method: "POST",
        body: JSON.stringify({
          patient_phone: patientPhone,
          channels: selected,
          duration_minutes: duration,
        }),
      });
      setDemoCode(created.demo_code ?? null);
      setPatientPhone("");
      await refresh();
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "Failed to request consent");
    } finally {
      setBusy(false);
    }
  }

  function openVerify(request: ConsentRequest) {
    setActiveRequest(request);
    setVerifyCode("");
    setVerifyError(null);
  }

  function closeVerify() {
    patientTabRef.current?.close();
    patientTabRef.current = null;
    setActiveRequest(null);
    setVerifyCode("");
    setVerifyError(null);
  }

  async function verifyCodeForRequest() {
    if (!activeRequest?.patient) return;

    setVerifying(true);
    setVerifyError(null);

    try {
      await apiFetch(`/api/v1/consent/requests/${activeRequest.id}/verify`, {
        method: "POST",
        body: JSON.stringify({ code: verifyCode }),
      });

      const patientId = activeRequest.patient.id;
      setActiveRequest(null);
      setVerifyCode("");
      await refresh();

      if (patientTabRef.current) {
        patientTabRef.current.location.href = `/provider/patients/${patientId}`;
      } else {
        window.open(`/provider/patients/${patientId}`, "_blank");
      }
      patientTabRef.current = null;
    } catch (verifyFailure) {
      patientTabRef.current?.close();
      patientTabRef.current = null;
      setVerifyError(
        verifyFailure instanceof Error ? verifyFailure.message : "Failed to verify code",
      );
    } finally {
      setVerifying(false);
    }
  }

  async function revokeGrant(grantId: string) {
    setBusy(true);
    setError(null);
    try {
      await apiFetch(`/api/v1/consent/grants/${grantId}/revoke`, { method: "POST" });
      await refresh();
    } catch (revokeError) {
      setError(revokeError instanceof Error ? revokeError.message : "Failed to remove access");
    } finally {
      setBusy(false);
    }
  }

  const latestRequests = requests.filter(
    (request, index) =>
      requests.findIndex((item) => item.patient?.id === request.patient?.id) === index,
  );
  const latestGrants = grants.filter(
    (grant, index) =>
      grants.findIndex((item) => item.patient?.id === grant.patient?.id) === index,
  );
  const noChannels = !channels.sms && !channels.email;

  return (
    <>
      <section className="panel" id="consent">
        <div className="page-head" style={{ marginBottom: "1.25rem" }}>
          <h2 className="panel-title" style={{ margin: 0 }}>Consent ledger</h2>
          <button type="button" onClick={() => void refresh()} className="link">Refresh</button>
        </div>

        {error ? <div className="banner banner--error">{error}</div> : null}

        <form onSubmit={submit} style={{ marginBottom: demoCode ? "1.5rem" : 0 }}>
          <label className="field">
            <span className="field-label">Patient phone</span>
            <input
              className="input"
              required
              type="tel"
              value={patientPhone}
              onChange={(event) => setPatientPhone(event.target.value)}
              placeholder="919876543210"
            />
          </label>
          <div style={{ display: "flex", gap: "1.5rem", marginBottom: "1.1rem" }}>
            <label className="field-label" style={{ margin: 0 }}>
              <input
                type="checkbox"
                checked={channels.sms}
                onChange={(event) =>
                  setChannels((current) => ({ ...current, sms: event.target.checked }))
                }
              />{" "}
              SMS
            </label>
            <label className="field-label" style={{ margin: 0 }}>
              <input
                type="checkbox"
                checked={channels.email}
                onChange={(event) =>
                  setChannels((current) => ({ ...current, email: event.target.checked }))
                }
              />{" "}
              Email
            </label>
          </div>
          <label className="field">
            <span className="field-label">Access duration</span>
            <select
              className="select"
              required
              value={duration}
              onChange={(event) => setDuration(Number(event.target.value))}
            >
              {(options?.durations ?? []).map((option) => (
                <option key={option.minutes} value={option.minutes}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
          <button type="submit" disabled={busy || noChannels} className="btn btn--primary">
            {busy ? "Sending" : "Send request"}
          </button>
        </form>

        {demoCode ? (
          <div className="ledger" style={{ marginBottom: "1.5rem" }}>
            <div className="ledger-head">
              <span>Demo consent code</span>
              <span>Show to patient</span>
              <span>Delivery</span>
            </div>
            <div className="ledger-row">
              <span className="ledger-code" data-testid="demo-code">
                {demoCode}
              </span>
              <span className="ledger-meta">Patient enters this in their portal</span>
              <span className="status status--pending">Demo</span>
            </div>
          </div>
        ) : null}

        <h3 className="summary-label" style={{ marginTop: "2rem" }}>Requests</h3>
        {latestRequests.length === 0 ? (
          <p className="ledger-meta">No consent requests yet.</p>
        ) : (
          <div className="ledger">
            {latestRequests.map((request) => (
              <div key={request.id} data-testid="request-card" className="ledger-row">
                <span className="ledger-date">{formatTime(request.created_at)}</span>
                <div>
                  <div className="ledger-title">{request.patient?.full_name ?? "Patient"}</div>
                  <div className="ledger-meta">
                    {request.patient?.phone} · {request.duration_minutes} min ·{" "}
                    {request.code_sent_at
                      ? `Code sent ${formatTime(request.code_sent_at)}`
                      : "Code not sent"}
                  </div>
                </div>
                <div className="ledger-actions">
                  <span className={statusClass(request.status)}>{request.status}</span>
                  {request.status === "pending" && request.patient ? (
                    <button
                      type="button"
                      onClick={() => openVerify(request)}
                      className="btn"
                    >
                      Enter code
                    </button>
                  ) : null}
                </div>
              </div>
            ))}
          </div>
        )}

        <h3 className="summary-label" style={{ marginTop: "2rem" }}>Access grants</h3>
        {latestGrants.length === 0 ? (
          <p className="ledger-meta">No access grants yet.</p>
        ) : (
          <div className="ledger">
            {latestGrants.map((grant) => (
              <div key={grant.id} data-testid="grant-card" className="ledger-row">
                <span className="ledger-code">{formatTime(grant.expires_at)}</span>
                <div>
                  <div className="ledger-title">{grant.patient?.full_name ?? "Patient"}</div>
                  <div className="ledger-meta">
                    {grant.patient?.phone}
                    {grant.revoked_at ? " · revoked" : ""}
                  </div>
                </div>
                <div className="ledger-actions">
                  {grant.is_active && !grant.revoked_at && grant.patient ? (
                    <Link
                      href={`/provider/patients/${grant.patient.id}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="link"
                    >
                      View patient
                    </Link>
                  ) : null}
                  {!grant.revoked_at ? (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void revokeGrant(grant.id)}
                      className="btn btn--danger"
                    >
                      Remove
                    </button>
                  ) : null}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {activeRequest ? (
        <div className="overlay" role="dialog" aria-label="Enter consent code">
          <div className="overlay-panel">
            <div className="page-head" style={{ marginBottom: "1rem" }}>
              <div>
                <h3 className="panel-title" style={{ margin: 0 }}>Enter consent code</h3>
                <p className="ledger-meta">
                  {activeRequest.patient?.full_name ?? "Patient"} · {activeRequest.patient?.phone}
                </p>
              </div>
              <button type="button" onClick={closeVerify} aria-label="Close" className="rule-close">
                ×
              </button>
            </div>
            {verifyError ? <div className="banner banner--error">{verifyError}</div> : null}
            <form
              onSubmit={(event) => {
                event.preventDefault();
                patientTabRef.current = window.open("", "_blank");
                void verifyCodeForRequest();
              }}
            >
              <label className="field">
                <span className="field-label">6-digit code</span>
                <input
                  autoFocus
                  required
                  inputMode="numeric"
                  pattern="[0-9]{6}"
                  maxLength={6}
                  value={verifyCode}
                  onChange={(event) => setVerifyCode(event.target.value)}
                  placeholder="123456"
                  className="input mono"
                />
              </label>
              <div style={{ display: "flex", gap: "0.75rem" }}>
                <button
                  type="submit"
                  disabled={verifying || verifyCode.length !== 6}
                  className="btn btn--primary"
                >
                  {verifying ? "Verifying" : "Verify and open patient"}
                </button>
                <button type="button" onClick={closeVerify} className="btn">
                  Cancel
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </>
  );
}
