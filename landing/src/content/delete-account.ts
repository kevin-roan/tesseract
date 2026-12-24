import type { LegalDoc } from "@/components/legal-document";

const email = process.env.NEXT_PUBLIC_SUPPORT_EMAIL;

export const deleteAccount = {
  title: "Delete your account",
  updated: "December 24, 2026",
  lead: "How to delete the account you use with the Tesseract apps, and the data that goes with it.",
  sections: [
    {
      id: "tailscale",
      title: "If you signed in with Tailscale",
      body: [
        "That account is held by Tailscale, not by Tesseract, so you delete it with them. If you own the tailnet, open the Tailscale admin console, go to General settings, choose Delete tailnet and confirm. Tailscale then removes the tailnet's devices, users and related data, and cancels any paid subscription. Signing in again creates a new tailnet.",
        "If you belong to a tailnet someone else owns, ask its owner or an admin to remove your user.",
        "Tailscale's instructions: https://tailscale.com/docs/account/delete-tailnet",
      ],
    },
    {
      id: "tesseract",
      title: "If you have a Tesseract account",
      body: [
        "In the mobile app, open Settings, then Tesseract account, then tap Delete account and confirm.",
        "This permanently removes your account, its sign-in sessions and every device on your Tesseract Network. It can't be undone.",
        ...(email
          ? [
              `Without the app, email ${email} from the address on your account and ask us to delete it. The same data is removed.`,
            ]
          : []),
      ],
    },
    {
      id: "data",
      title: "Data on your own server",
      body: [
        "Your repositories, conversations and other work live in the sandbox you run, so deleting an account doesn't erase them. To delete them, remove the sandbox container and its volumes, then uninstall the apps.",
        "Data held by other services you connected, such as Claude or GitHub, is deleted through those services.",
      ],
    },
    {
      id: "contact",
      title: "Contact",
      body: ["Need help deleting your account? Reach us through the support page."],
    },
  ],
} satisfies LegalDoc;
