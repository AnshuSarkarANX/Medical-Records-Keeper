"use client";

import { useState } from "react";

const FEATURES = [
  {
    feature: "Phone OTP login",
    benefit: "No password to forget; the demo code appears on screen.",
    where: "Both portals",
  },
  {
    feature: "Patient-controlled consent",
    benefit: "You decide who may read your record, and for how long.",
    where: "Consent ledger",
  },
  {
    feature: "Time-limited grants",
    benefit: "Access expires on its own and can be revoked at any moment.",
    where: "Access ledger",
  },
  {
    feature: "Visits and prescriptions",
    benefit: "Care entries stay together in one ruled history.",
    where: "Patient record",
  },
  {
    feature: "Verifiable prescriptions",
    benefit: "A printed copy carries a code that proves where it came from.",
    where: "Print page",
  },
  {
    feature: "Append-only audit",
    benefit: "Every view, approval, and revocation leaves a trace.",
    where: "Audit trail",
  },
];

export function FeatureRail() {
  const [index, setIndex] = useState(0);
  const feature = FEATURES[index];
  const count = FEATURES.length;

  function move(direction: number) {
    setIndex((current) => (current + direction + count) % count);
  }

  return (
    <div
      className="feature-rail"
      role="region"
      aria-label="Features"
      tabIndex={0}
      onKeyDown={(event) => {
        if (event.key === "ArrowRight") {
          event.preventDefault();
          move(1);
        }
        if (event.key === "ArrowLeft") {
          event.preventDefault();
          move(-1);
        }
      }}
    >
      <div className="feature-rail-top">
        <span className="summary-label">{feature.where}</span>
        <span className="ledger-code">
          {String(index + 1).padStart(2, "0")} / {String(count).padStart(2, "0")}
        </span>
      </div>

      <div className="feature-rail-body" key={index} data-animate="true" aria-live="polite">
        <div className="feature-name">{feature.feature}</div>
        <p className="feature-benefit">{feature.benefit}</p>
      </div>

      <div className="rail-progress" aria-hidden="true">
        <span style={{ transform: `scaleX(${(index + 1) / count})` }} />
      </div>

      <div className="rail-controls">
        <button
          type="button"
          className="btn"
          aria-label="Previous feature"
          onClick={() => move(-1)}
        >
          Previous
        </button>
        <button
          type="button"
          className="btn"
          aria-label="Next feature"
          onClick={() => move(1)}
        >
          Next
        </button>
      </div>
    </div>
  );
}
