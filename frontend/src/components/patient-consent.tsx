"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import { apiFetch } from "@/lib/api";
import { formatTime } from "@/lib/format";
import type { AccessGrant, ConsentRequest } from "@/lib/types";

type AccessEntry =
  | { kind: "request"; key: string; at: string; request: ConsentRequest }
  | { kind: "grant"; key: string; at: string; grant: AccessGrant };

async function fetchConsentData(): Promise<[ConsentRequest[], AccessGrant[]]> {
  return Promise.all([
    apiFetch<ConsentRequest[]>("/api/v1/consent/my/requests"),
    apiFetch<AccessGrant[]>("/api/v1/consent/my/grants"),
  ]);
}

function statusClass(status: string): string {
  if (status === "approved" || status === "active") return "status status--active";
  if (status === "pending") return "status status--pending";
  return "status status--expired";
}

export function PatientConsent({
  limit,
  showViewAll = false,
}: {
  limit?: number;
  showViewAll?: boolean;
}) {
  const [requests, setRequests] = useState<ConsentRequest[]>([]);
  const [grants, setGrants] = useState<AccessGrant[]>([]);
  const [codes, setCodes] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    fetchConsentData()
      .then(([requestList, grantList]) => {
        if (cancelled) return;
        setRequests(requestList);
        setGrants(grantList);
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
      const [requestList, grantList] = await fetchConsentData();
      setRequests(requestList);
      setGrants(grantList);
      setError(null);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Failed to load consent data");
    }
  }

  async function approve(requestId: string) {
    setBusy(requestId);
    setError(null);
    try {
      await apiFetch(`/api/v1/consent/my/requests/${requestId}/approve`, {
        method: "POST",
        body: JSON.stringify({ code: codes[requestId] ?? "" }),
      });
      setCodes((current) => ({ ...current, [requestId]: "" }));
      await refresh();
    } catch (approveError) {
      setError(approveError instanceof Error ? approveError.message : "Failed to approve");
    } finally {
      setBusy(null);
    }
  }

  async function revoke(grantId: string) {
    setBusy(grantId);
    setError(null);
    try {
      await apiFetch(`/api/v1/consent/my/grants/${grantId}/revoke`, { method: "POST" });
      await refresh();
    } catch (revokeError) {
      setError(revokeError instanceof Error ? revokeError.message : "Failed to revoke");
    } finally {
      setBusy(null);
    }
  }

  const entries: AccessEntry[] = [
    ...requests.map((request) => ({
      kind: "request" as const,
      key: request.id,
      at: request.created_at,
      request,
    })),
    ...grants.map((grant) => ({
      kind: "grant" as const,
      key: grant.id,
      at: grant.starts_at,
      grant,
    })),
  ].sort((a, b) => b.at.localeCompare(a.at));

  const visible = limit === undefined ? entries : entries.slice(0, limit);

  return (
    <section className="panel" id="consent">
      <div className="page-head" style={{ marginBottom: "1rem" }}>
        <h2 className="panel-title" style={{ margin: 0 }}>Consent and access</h2>
        <div className="ledger-actions">
          <button type="button" onClick={() => void refresh()} className="link">Refresh</button>
          {showViewAll || (limit !== undefined && entries.length > limit) ? (
            <Link className="link" href="/patient/access">View all</Link>
          ) : null}
        </div>
      </div>

      {error ? <div className="banner banner--error">{error}</div> : null}

      {visible.length === 0 ? (
        <p className="ledger-meta">No access entries yet.</p>
      ) : (
        <div className="ledger">
          <div className="ledger-head">
            <span>When</span>
            <span>Entry</span>
            <span>Status</span>
          </div>
          {visible.map((entry) => {
            if (entry.kind === "request") {
              const request = entry.request;
              return (
                <div
                  key={entry.key}
                  data-testid="patient-request-card"
                  className="ledger-row"
                >
                  <span className="ledger-date">{formatTime(entry.at)}</span>
                  <div>
                    <div className="ledger-title">
                      {request.organization?.name ?? "Organization"}
                    </div>
                    <div className="ledger-meta">
                      Request · {request.duration_minutes} min · {request.channels.join(", ")}
                      {request.code_sent_at ? ` · code sent ${formatTime(request.code_sent_at)}` : ""}
                    </div>
                    {request.status === "pending" ? (
                      <div style={{ display: "flex", gap: "0.75rem", marginTop: "0.75rem" }}>
                        <input
                          className="input mono"
                          style={{ maxWidth: "9rem" }}
                          inputMode="numeric"
                          maxLength={6}
                          value={codes[request.id] ?? ""}
                          onChange={(event) =>
                            setCodes((current) => ({ ...current, [request.id]: event.target.value }))
                          }
                          placeholder="6-digit code"
                        />
                        <button
                          type="button"
                          disabled={busy === request.id || (codes[request.id] ?? "").length !== 6}
                          onClick={() => void approve(request.id)}
                          className="btn btn--primary"
                        >
                          Approve
                        </button>
                      </div>
                    ) : null}
                  </div>
                  <span className={statusClass(request.status)}>{request.status}</span>
                </div>
              );
            }

            const grant = entry.grant;
            const grantStatus = grant.revoked_at ? "revoked" : grant.is_active ? "active" : "expired";
            return (
              <div key={entry.key} data-testid="patient-grant-card" className="ledger-row">
                <span className="ledger-date">{formatTime(entry.at)}</span>
                <div>
                  <div className="ledger-title">
                    {grant.organization?.name ?? "Organization"}
                  </div>
                  <div className="ledger-meta">Grant · until {formatTime(grant.expires_at)}</div>
                </div>
                <div className="ledger-actions">
                  <span className={statusClass(grantStatus)}>{grantStatus}</span>
                  {grant.is_active && !grant.revoked_at ? (
                    <button
                      type="button"
                      disabled={busy === grant.id}
                      onClick={() => void revoke(grant.id)}
                      className="btn btn--danger"
                    >
                      Revoke
                    </button>
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
