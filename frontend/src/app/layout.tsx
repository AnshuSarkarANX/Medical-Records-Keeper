import type { Metadata } from "next";
import { Archivo, DM_Mono } from "next/font/google";
import "./globals.css";

// Archivo: sturdy, unshowy grotesk with the weight an account-book record needs.
// DM Mono: tabular ledger numerals and codes, quieter than the usual tech mono.
const ledgerSans = Archivo({
  subsets: ["latin"],
  variable: "--font-sans",
  display: "swap",
});

const ledgerMono = DM_Mono({
  subsets: ["latin"],
  weight: ["400", "500"],
  variable: "--font-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Medical Record Keeper",
  description: "Patient and provider medical records",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${ledgerSans.variable} ${ledgerMono.variable}`}>
      <body>
        {/* THESIS: Medical records as a kept account book — an append-only ledger of care, not a card dashboard. Refuses the generic SaaS admin template and clinical clichés.
        OWN-WORLD: Warm paper ground, ink text, 1px ruled lines, tabular mono dates and codes, one oxide-red rule for access status. No rounded cards or gradients.
        STORY: Patients see every entry in their record and who may reach it; providers see the same ledger with patient rows and expiry states. Trust comes from visible provenance.
        FIRST VIEWPORT: A summary strip of active access and expiring grants, then a ruled ledger with date, entry, and status columns; the primary action sits at the page top right.
        FORM: Ledger / account book, position 7 of grounded candidates, seed 7a30db3c. Raised by darkroom strike-rule, design-annual hairlines, transit status vocabulary, and Crouwel visible grid.
        FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance. */}
        {children}
      </body>
    </html>
  );
}
