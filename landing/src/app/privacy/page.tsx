import type { Metadata } from "next";

import LegalDocument from "@/components/legal-document";
import { privacy } from "@/content/privacy";

export const metadata: Metadata = {
  title: "Privacy Policy · Tesseract",
  description: "What the Tesseract apps, sandbox image and website do, and don't do, with your data.",
  alternates: { canonical: "/privacy" },
};

export default function PrivacyPage() {
  return <LegalDocument doc={privacy} />;
}
