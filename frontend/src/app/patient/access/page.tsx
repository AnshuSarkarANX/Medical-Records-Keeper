import { PatientConsent } from "@/components/patient-consent";
import { PatientHeader } from "@/components/patient-header";

export default function PatientAccessPage() {
  return (
    <main className="page">
      <PatientHeader
        title="All access"
        subtitle="Every consent request and grant on your record."
      />
      <PatientConsent />
    </main>
  );
}
