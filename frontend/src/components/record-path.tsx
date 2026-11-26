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

const STOPS = [18, 52, 86];

export function RecordPath() {
  const sectionRef = useRef<HTMLElement>(null);
  const [progress, setProgress] = useState(12);

  useEffect(() => {
    const section = sectionRef.current;
    if (!section) return;

    let frame = 0;
    const update = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const rect = section.getBoundingClientRect();
        const viewport = window.innerHeight;
        const travelled = viewport - rect.top;
        const total = rect.height + viewport;
        const next = Math.max(0, Math.min(100, (travelled / total) * 100));
        setProgress(next);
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
    <section
      ref={sectionRef}
      className="portfolio-section"
      style={{ "--path-progress": progress } as React.CSSProperties}
    >
      <h2>How a record moves</h2>
      <div className="portfolio-path">
        <div className="path-rail" aria-hidden="true">
          <svg viewBox="0 0 60 400" preserveAspectRatio="none">
            <path className="path-line" pathLength={100} d="M30 20 L30 380" />
            {STOPS.map((stop, index) => (
              <g
                key={stop}
                className="path-stop"
                data-reached={progress >= stop}
                transform={`translate(30 ${80 + index * 120})`}
              >
                <circle r="11" />
                <circle r="3.5" />
              </g>
            ))}
          </svg>
        </div>

        <div className="flow-list">
          {STEPS.map((step, index) => (
            <div
              key={step.number}
              className="flow-row"
              data-reached={progress >= STOPS[index]}
            >
              <span className="ledger-code">{step.number}</span>
              <div className="ledger-title">{step.title}</div>
              <p className="ledger-meta">{step.text}</p>
              <span className="status">Recorded</span>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
