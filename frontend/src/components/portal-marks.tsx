import Link from "next/link";

function PatientMark() {
  return (
    <svg className="portal-mark" viewBox="0 0 72 72" fill="none" aria-hidden="true">
      <rect x="10" y="8" width="52" height="56" stroke="currentColor" strokeWidth="1.5" />
      <line x1="18" y1="22" x2="54" y2="22" stroke="currentColor" strokeWidth="1.5" />
      <line x1="18" y1="34" x2="46" y2="34" stroke="currentColor" strokeWidth="1.5" />
      <line x1="18" y1="46" x2="50" y2="46" stroke="currentColor" strokeWidth="1.5" />
      <circle cx="50" cy="52" r="8" stroke="currentColor" strokeWidth="1.5" />
    </svg>
  );
}

function ProviderMark() {
  return (
    <svg className="portal-mark" viewBox="0 0 72 72" fill="none" aria-hidden="true">
      <rect x="8" y="14" width="56" height="44" stroke="currentColor" strokeWidth="1.5" />
      <line x1="8" y1="28" x2="64" y2="28" stroke="currentColor" strokeWidth="1.5" />
      <path d="M26 50V36h8a6 6 0 0 1 0 12h-8" stroke="currentColor" strokeWidth="1.5" />
      <line x1="40" y1="40" x2="54" y2="40" stroke="currentColor" strokeWidth="1.5" />
      <line x1="40" y1="48" x2="50" y2="48" stroke="currentColor" strokeWidth="1.5" />
    </svg>
  );
}

function RevealCircle() {
  return (
    <svg className="reveal-circle" viewBox="0 0 200 200" fill="none" aria-hidden="true">
      <g className="reveal-ink" stroke="var(--ink)" strokeWidth="1">
        <line x1="42" y1="78" x2="128" y2="78" />
        <line x1="58" y1="94" x2="150" y2="94" />
        <line x1="34" y1="110" x2="116" y2="110" />
        <line x1="66" y1="126" x2="144" y2="126" />
        <path d="M52 58h36" />
      </g>
      <g className="reveal-moss" stroke="var(--moss)" strokeWidth="1.25">
        <circle cx="138" cy="62" r="18" />
        <path d="M130 62h16M138 54v16" />
      </g>
    </svg>
  );
}

export function PortalMarks() {
  return (
    <div className="portal-mark-grid">
      <Link
        href="/patient"
        target="_blank"
        rel="noopener noreferrer"
        aria-label="Patient portal"
        className="portal-tile"
      >
        <RevealCircle />
        <PatientMark />
        <span className="portal-name">Patient portal</span>
        <span className="ledger-meta">Your record, consent, visits and prescriptions</span>
        <span className="link">Open</span>
      </Link>

      <Link
        href="/provider"
        target="_blank"
        rel="noopener noreferrer"
        aria-label="Provider portal"
        className="portal-tile"
      >
        <RevealCircle />
        <ProviderMark />
        <span className="portal-name">Provider portal</span>
        <span className="ledger-meta">Clinic desk, consent, visits and prescriptions</span>
        <span className="link">Open</span>
      </Link>
    </div>
  );
}
