import type { Metadata } from "next";

import LegalDocument from "@/components/legal-document";
import { terms } from "@/content/terms";

export const metadata: Metadata = {
  title: "Terms of Use · Tesseract",
  description: "The terms that apply to the Tesseract apps, sandbox image and website.",
  alternates: { canonical: "/terms" },
};

export default function TermsPage() {
  return <LegalDocument doc={terms} />;
}
