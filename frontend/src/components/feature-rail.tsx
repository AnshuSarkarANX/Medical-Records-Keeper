"use client";

import { useState } from "react";

const FEATURES = [
  {
    short: "OTP",
    feature: "Phone OTP login",
    benefit: "No password to forget; the demo code appears on screen.",
    where: "Both portals",
  },
  {
    short: "Consent",
    feature: "Patient-controlled consent",
    benefit: "You decide who may read your record, and for how long.",
    where: "Consent ledger",
  },
  {
    short: "Grants",
    feature: "Time-limited grants",
    benefit: "Access expires on its own and can be revoked at any moment.",
    where: "Access ledger",
  },
  {
    short: "Visits",
    feature: "Visits and prescriptions",
    benefit: "Care entries stay together in one ruled history.",
    where: "Patient record",
  },
  {
    short: "Rx",
    feature: "Verifiable prescriptions",
    benefit: "A printed copy carries a code that proves where it came from.",
    where: "Print page",
  },
  {
    short: "Audit",
    feature: "Append-only audit",
    benefit: "Every view, approval, and revocation leaves a trace.",
    where: "Audit trail",
  },
];

function Arrow({ direction }: { direction: "left" | "right" }) {
  return (
    <svg width="12" height="8" viewBox="0 0 12 8" fill="none" aria-hidden="true">
      {direction === "left" ? (
        <>
          <path d="M12 4H1" stroke="currentColor" strokeWidth="1.5" />
          <path d="M4 1L1 4l3 3" stroke="currentColor" strokeWidth="1.5" />
        </>
      ) : (
        <>
          <path d="M0 4h11" stroke="currentColor" strokeWidth="1.5" />
          <path d="M8 1l3 3-3 3" stroke="currentColor" strokeWidth="1.5" />
        </>
      )}
    </svg>
  );
}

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
      <div className="feature-rail-grid">
        <div className="feature-index" aria-label="Feature index">
          {FEATURES.map((item, itemIndex) => (
            <button
              key={item.feature}
              type="button"
              className="feature-index-button"
              data-active={itemIndex === index}
              aria-current={itemIndex === index}
              onClick={() => setIndex(itemIndex)}
            >
              <span className="ledger-code">{String(itemIndex + 1).padStart(2, "0")}</span>
              <span>{item.short}</span>
            </button>
          ))}
        </div>

        <div className="feature-panel">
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
              <Arrow direction="left" />
              Previous
            </button>
            <button
              type="button"
              className="btn"
              aria-label="Next feature"
              onClick={() => move(1)}
            >
              Next
              <Arrow direction="right" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
