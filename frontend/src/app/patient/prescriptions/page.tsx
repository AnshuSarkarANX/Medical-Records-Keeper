import { PatientHeader } from "@/components/patient-header";
import { PatientRecords } from "@/components/patient-records";

export default function PatientPrescriptionsPage() {
  return (
    <main className="page">
      <PatientHeader
        title="Prescriptions"
        subtitle="Every prescription issued against your record."
      />
      <PatientRecords />
    </main>
  );
}
