import { FeatureRail } from "@/components/feature-rail";
import { LedgerFigure } from "@/components/ledger-figure";
import { PortalMarks } from "@/components/portal-marks";
import { RecordFlow } from "@/components/record-flow";

export default function Home() {
  return (
    <main className="page home-landing">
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

      <RecordFlow />

      <section className="portfolio-section">
        <h2>What the ledger keeps</h2>
        <FeatureRail />
      </section>

      <section className="portfolio-section">
        <h2>Enter the portals</h2>
        <PortalMarks />
      </section>
    </main>
  );
}
