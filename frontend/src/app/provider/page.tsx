"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { ProviderConsent } from "@/components/provider-consent";
import { ApiError, apiFetch } from "@/lib/api";
import { formatTime } from "@/lib/format";
import type {
  AccessGrant,
  AuthResponse,
  ConsentRequest,
  Organization,
  StaffMember,
} from "@/lib/types";

const STAFF_ROLES = ["doctor", "reception", "lab_tech", "org_admin"] as const;
type StaffRole = (typeof STAFF_ROLES)[number];

type StaffForm = {
  phone: string;
  fullName: string;
  role: StaffRole;
};

const initialStaffForm: StaffForm = {
  phone: "",
  fullName: "",
  role: "doctor",
};

function formatRole(role: string): string {
  return role.replaceAll("_", " ");
}

export default function ProviderDashboardPage() {
  const router = useRouter();
  const [auth, setAuth] = useState<AuthResponse | null>(null);
  const [organization, setOrganization] = useState<Organization | null>(null);
  const [staff, setStaff] = useState<StaffMember[]>([]);
  const [grants, setGrants] = useState<AccessGrant[]>([]);
  const [requests, setRequests] = useState<ConsentRequest[]>([]);
  const [form, setForm] = useState<StaffForm>(initialStaffForm);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      try {
        const authData = await apiFetch<AuthResponse>("/api/v1/auth/me");
        if (cancelled) return;

        if (authData.actor_type !== "staff") {
          setAuth(authData);
          setError(
            "You are signed in as a patient. Use a separate browser profile for the provider portal.",
          );
          return;
        }

        const [organizationData, staffData, grantData, requestData] = await Promise.all([
          apiFetch<Organization>("/api/v1/organizations/me"),
          apiFetch<StaffMember[]>("/api/v1/organizations/me/staff"),
          apiFetch<AccessGrant[]>("/api/v1/consent/grants"),
          apiFetch<ConsentRequest[]>("/api/v1/consent/requests"),
        ]);
        if (cancelled) return;

        setAuth(authData);
        setOrganization(organizationData);
        setStaff(staffData);
        setGrants(grantData);
        setRequests(requestData);
      } catch (loadError) {
        if (cancelled) return;
        if (loadError instanceof ApiError && loadError.status === 401) {
          router.replace("/provider/login");
          return;
        }
        setError(loadError instanceof Error ? loadError.message : "Failed to load provider data");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    load();

    return () => {
      cancelled = true;
    };
  }, [router]);

  async function refreshStaff() {
    const staffData = await apiFetch<StaffMember[]>("/api/v1/organizations/me/staff");
    setStaff(staffData);
  }

  async function addStaff(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    setNotice(null);

    try {
      await apiFetch<StaffMember>("/api/v1/organizations/me/staff", {
        method: "POST",
        body: JSON.stringify({
          phone: form.phone,
          full_name: form.fullName,
          role: form.role,
        }),
      });
      setForm(initialStaffForm);
      setNotice("Staff member added.");
      await refreshStaff();
    } catch (addError) {
      setError(addError instanceof Error ? addError.message : "Failed to add staff");
    } finally {
      setBusy(false);
    }
  }

  async function logout() {
    try {
      await apiFetch("/api/v1/auth/logout", { method: "POST" });
    } finally {
      window.location.replace("/provider/login");
    }
  }

  if (loading) {
    return (
      <main className="page page--narrow">
        <p className="ledger-meta">Loading provider account...</p>
      </main>
    );
  }

  if (!organization || !auth?.staff) {
    return (
      <main className="page page--narrow">
        <div className="banner banner--error">{error ?? "Provider account not available."}</div>
        <div style={{ display: "flex", gap: "1.5rem", marginTop: "1.5rem" }}>
          <Link className="link" href="/provider/login">Provider login</Link>
          <Link className="link" href="/patient">Patient portal</Link>
        </div>
        {auth ? (
          <button type="button" onClick={logout} className="btn" style={{ marginTop: "1.5rem" }}>
            Log out
          </button>
        ) : null}
      </main>
    );
  }

  const isAdmin = auth.staff.role === "org_admin";
  const activeGrants = grants.filter((grant) => grant.is_active && !grant.revoked_at);
  const nextExpiry = activeGrants.length
    ? activeGrants.reduce((earliest, grant) =>
        grant.expires_at < earliest.expires_at ? grant : earliest,
      ).expires_at
    : null;
  const pendingRequests = requests.filter((request) => request.status === "pending").length;

  return (
    <main className="page">
      <div className="page-head">
        <div>
          <h1 className="page-title">{organization.name}</h1>
          <p className="page-sub">
            {auth.staff.full_name ?? "Staff member"} · {formatRole(auth.staff.role)} ·{" "}
            <button type="button" onClick={logout} className="link">Log out</button>
          </p>
        </div>
        <button
          type="button"
          className="btn btn--primary"
          onClick={() => document.getElementById("consent")?.scrollIntoView({ behavior: "smooth" })}
        >
          Request access
        </button>
      </div>

      {error ? <div className="banner banner--error">{error}</div> : null}
      {notice ? <div className="banner" style={{ borderColor: "var(--moss)", color: "var(--moss)" }}>{notice}</div> : null}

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

      <section className="panel">
        <h2 className="panel-title">Organization record</h2>
        <div className="ledger">
          <div className="ledger-row">
            <span className="ledger-date">Type</span>
            <span className="ledger-meta">{formatRole(organization.type)}</span>
            <span className="status">Registered</span>
          </div>
          <div className="ledger-row">
            <span className="ledger-date">Owner phone</span>
            <span className="ledger-meta mono">{organization.owner_phone}</span>
            <span className="status">Owner</span>
          </div>
          <div className="ledger-row">
            <span className="ledger-date">Verification</span>
            <span className="ledger-meta">
              {organization.is_verified ? "Verified" : "Not verified (demo)"}
            </span>
            <span className="status">Demo</span>
          </div>
          <div className="ledger-row">
            <span className="ledger-date">Staff</span>
            <span className="ledger-meta mono">{staff.length}</span>
            <span className="status">Ledger</span>
          </div>
        </div>
      </section>

      <section className="panel">
        <h2 className="panel-title">Staff ledger</h2>
        <div className="ledger">
          <div className="ledger-head">
            <span>Phone</span>
            <span>Name</span>
            <span>Role</span>
          </div>
          {staff.map((member) => (
            <div key={member.id} className="ledger-row">
              <span className="ledger-code">{member.phone}</span>
              <span className="ledger-title">{member.full_name ?? "Unnamed staff"}</span>
              <span className="status">{formatRole(member.role)}</span>
            </div>
          ))}
        </div>

        {isAdmin ? (
          <form onSubmit={addStaff} style={{ marginTop: "2rem" }}>
            <h3 className="summary-label">Add staff member</h3>
            <label className="field">
              <span className="field-label">Full name</span>
              <input
                className="input"
                required
                minLength={2}
                maxLength={200}
                value={form.fullName}
                onChange={(event) =>
                  setForm((current) => ({ ...current, fullName: event.target.value }))
                }
              />
            </label>
            <label className="field">
              <span className="field-label">Phone</span>
              <input
                className="input"
                required
                type="tel"
                value={form.phone}
                onChange={(event) =>
                  setForm((current) => ({ ...current, phone: event.target.value }))
                }
              />
            </label>
            <label className="field">
              <span className="field-label">Role</span>
              <select
                className="select"
                value={form.role}
                onChange={(event) =>
                  setForm((current) => ({ ...current, role: event.target.value as StaffRole }))
                }
              >
                {STAFF_ROLES.map((role) => (
                  <option key={role} value={role}>
                    {formatRole(role)}
                  </option>
                ))}
              </select>
            </label>
            <button type="submit" disabled={busy} className="btn btn--primary">
              {busy ? "Adding" : "Add staff"}
            </button>
          </form>
        ) : null}
      </section>

      <ProviderConsent />

      <section className="panel">
        <h2 className="panel-title">Visits and prescriptions</h2>
        <p className="ledger-meta">
          Open a patient from an active access grant to add visits and issue prescriptions.
        </p>
      </section>
    </main>
  );
}
