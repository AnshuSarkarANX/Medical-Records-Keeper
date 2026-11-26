"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";

import { apiFetch } from "@/lib/api";

const LINKS = [
  { href: "/patient#latest-visit", label: "Latest visit" },
  { href: "/patient/access", label: "Access" },
  { href: "/patient/prescriptions", label: "Prescriptions" },
  { href: "/patient/test-results", label: "Test results" },
];

type PatientHeaderProps = {
  title: string;
  subtitle: string;
  subtitleMono?: boolean;
  showDesktopLogout?: boolean;
};

export function PatientHeader({
  title,
  subtitle,
  subtitleMono = false,
  showDesktopLogout = false,
}: PatientHeaderProps) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  async function logout() {
    try {
      await apiFetch("/api/v1/auth/logout", { method: "POST" });
    } finally {
      window.location.replace("/patient/login");
    }
  }

  return (
    <>
      <div className="page-head patient-head">
        <div className="patient-head-main">
          <div className="patient-head-title-row">
            <h1 className="page-title">{title}</h1>
            <button
              type="button"
              className="btn patient-nav-toggle"
              aria-expanded={open}
              aria-controls="patient-nav-links"
              onClick={() => setOpen((current) => !current)}
            >
              <svg width="16" height="12" viewBox="0 0 16 12" aria-hidden="true">
                <line x1="1" y1="1" x2="15" y2="1" stroke="currentColor" strokeWidth="1.5" />
                <line x1="1" y1="6" x2="15" y2="6" stroke="currentColor" strokeWidth="1.5" />
                <line x1="1" y1="11" x2="15" y2="11" stroke="currentColor" strokeWidth="1.5" />
              </svg>
              Menu
            </button>
          </div>
          <p className={subtitleMono ? "page-sub mono" : "page-sub"}>{subtitle}</p>
        </div>
        {showDesktopLogout ? (
          <button type="button" onClick={() => void logout()} className="btn patient-head-logout">
            Log out
          </button>
        ) : null}
      </div>

      <nav className={`patient-nav${open ? " is-open" : ""}`} aria-label="Patient sections">
        <div id="patient-nav-links" className={`patient-nav-links${open ? " is-open" : ""}`}>
          {LINKS.map((link) => {
            const targetPath = link.href.split("#")[0];
            const active =
              pathname === targetPath &&
              (targetPath !== "/patient" || link.href === "/patient#latest-visit");
            return (
              <Link
                key={link.href}
                href={link.href}
                data-active={active}
                onClick={() => setOpen(false)}
              >
                {link.label}
              </Link>
            );
          })}

          <button
            type="button"
            className="patient-nav-logout"
            data-testid="patient-menu-logout"
            onClick={() => void logout()}
          >
            <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true">
              <path d="M6 2H2v12h4" fill="none" stroke="currentColor" strokeWidth="1.5" />
              <path d="M6 8h7" fill="none" stroke="currentColor" strokeWidth="1.5" />
              <path d="M10 5l3 3-3 3" fill="none" stroke="currentColor" strokeWidth="1.5" />
            </svg>
            Log out
          </button>
        </div>
      </nav>
    </>
  );
}
