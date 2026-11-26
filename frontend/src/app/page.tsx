import { FeatureRail } from "@/components/feature-rail";
import { LedgerFigure } from "@/components/ledger-figure";
import { PortalMarks } from "@/components/portal-marks";
import { RecordPath } from "@/components/record-path";

const DEMANDS = [
  {
    demand: "No real patient data",
    rule: "Demo mode shows codes on screen and carries a visible warning. It is never a production mode.",
  },
  {
    demand: "Role-scoped writes",
    rule: "Only a doctor can add visits and prescriptions. Reception and lab staff cannot.",
  },
  {
    demand: "Time-limited by default",
    rule: "Durations are validated per organization type; a grant always has an expiry.",
  },
  {
    demand: "Provenance on every entry",
    rule: "Each view and change is written to an append-only audit ledger.",
  },
];

export default function Home() {
  return (
    <main className="page">
      <section className="portfolio-hero">
        <div>
          <h1 className="portfolio-display">Medical Record Keeper</h1>
          <p className="portfolio-lede">
            A kept account of care. Visits, prescriptions, and the people allowed to read them —
            recorded in one place, shared only for as long as the patient allows.
          </p>
        </div>
        <LedgerFigure />
      </section>

      <RecordPath />

      <section className="portfolio-section">
        <h2>What the ledger keeps</h2>
        <FeatureRail />

        <h2 style={{ marginTop: "3.5rem" }}>Design demands</h2>
        <div className="ledger">
          <div className="ledger-head">
            <span>Demand</span>
            <span>Rule it enforces</span>
            <span>Status</span>
          </div>
          {DEMANDS.map((item) => (
            <div key={item.demand} className="ledger-row">
              <span className="ledger-title">{item.demand}</span>
              <span className="ledger-meta">{item.rule}</span>
              <span className="status status--active">Held</span>
            </div>
          ))}
        </div>
      </section>

      <section className="portfolio-section">
        <h2>Enter the portals</h2>
        <PortalMarks />
      </section>
    </main>
  );
}
