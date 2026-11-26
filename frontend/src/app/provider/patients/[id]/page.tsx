import { Suspense } from "react";

import { ProviderPatientView } from "@/components/provider-patient-view";

export default function ProviderPatientPage() {
  return (
    <Suspense
      fallback={
        <main className="mx-auto max-w-3xl px-6 py-12">
          <p className="text-sm text-slate-600">Loading patient...</p>
        </main>
      }
    >
      <ProviderPatientView />
    </Suspense>
  );
}
