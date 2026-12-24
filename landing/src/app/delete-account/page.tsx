import type { Metadata } from "next";

import LegalDocument from "@/components/legal-document";
import { deleteAccount } from "@/content/delete-account";

export const metadata: Metadata = {
  title: "Delete your account · Tesseract",
  description: "How to delete your Tesseract or Tailscale account and the data that goes with it.",
  alternates: { canonical: "/delete-account" },
};

export default function DeleteAccountPage() {
  return <LegalDocument doc={deleteAccount} />;
}
