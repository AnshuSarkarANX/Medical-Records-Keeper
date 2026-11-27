"use client";

import { useEffect, useRef, useState } from "react";

const STEPS = [
  {
    number: "01",
    title: "Request",
    text: "A clinic finds the patient by phone, chooses a channel, and names how long access should last.",
  },
  {
    number: "02",
    title: "Approve",
    text: "The patient sees the request and enters the code. A grant opens with a start and an end.",
  },
  {
    number: "03",
    title: "Record",
    text: "Inside that window the provider writes a visit and issues a prescription tied to the same ledger.",
  },
];

export function RecordFlow() {
  const sectionRef = useRef<HTMLElement>(null);
  const [active, setActive] = useState(0);

  useEffect(() => {
    const section = sectionRef.current;
    if (!section) return;

    let frame = 0;
    const update = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const rect = section.getBoundingClientRect();
        const viewport = window.innerHeight;
        const progress = Math.max(
          0,
          Math.min(1, (viewport - rect.top) / (rect.height + viewport)),
        );
        setActive(Math.min(STEPS.length - 1, Math.floor(progress * STEPS.length)));
      });
    };

    update();
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, []);

  return (
    <section ref={sectionRef} className="portfolio-section">
      <h2>How a record moves</h2>

      <div className="step-progress" aria-label="Record flow progress">
        {STEPS.map((step, index) => (
          <button
            key={step.number}
            type="button"
            className="step-progress-cell"
            data-reached={index <= active}
            data-active={index === active}
            aria-current={index === active}
            onClick={() =>
              document
                .getElementById(`flow-step-${index}`)
                ?.scrollIntoView({ behavior: "smooth", block: "center" })
            }
          >
            <span className="ledger-code">{step.number}</span>
            <span className="step-progress-name">{step.title}</span>
            <span className="step-progress-rule" />
          </button>
        ))}
      </div>

      <div className="flow-list">
        {STEPS.map((step, index) => (
          <div
            key={step.number}
            id={`flow-step-${index}`}
            className="flow-row"
            data-reached={index <= active}
          >
            <span className="ledger-code">{step.number}</span>
            <div className="ledger-title">{step.title}</div>
            <p className="ledger-meta">{step.text}</p>
            <span className="status">{index <= active ? "Recorded" : "Pending"}</span>
          </div>
        ))}
      </div>
    </section>
  );
}
