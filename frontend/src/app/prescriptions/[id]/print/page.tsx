import { Suspense } from "react";

import { PrescriptionPrint } from "@/components/prescription-print";

export default function PrescriptionPrintPage() {
  return (
    <Suspense
      fallback={
        <main className="mx-auto max-w-3xl px-6 py-12">
          <p className="text-sm text-slate-600">Loading prescription...</p>
        </main>
      }
    >
      <PrescriptionPrint />
    </Suspense>
  );
}
