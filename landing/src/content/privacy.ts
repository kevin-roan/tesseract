import type { LegalDoc } from "@/components/legal-document";

export const privacy = {
  title: "Privacy Policy",
  updated: "December 24, 2026",
  lead: "Tesseract is self-hosted, so the short version is: your code, prompts and credentials stay on the server you run. This page explains the details.",
  sections: [
    {
      id: "scope",
      title: "What this policy covers",
      body: [
        "This policy covers the Tesseract mobile and desktop apps, the sandbox container image and this website (together, \"Tesseract\"). It explains what data Tesseract handles, where that data lives and who can see it.",
      ],
    },
    {
      id: "summary",
      title: "The short version",
      body: [
        "We don't run servers that receive your code, prompts, credentials or build artifacts. We don't sell data, we don't show ads and we don't use analytics or tracking in the apps or on this website.",
        "The data Tesseract works with lives in the sandbox on your own server, and the apps reach it only over your own Tailscale network.",
      ],
    },
    {
      id: "sandbox",
      title: "Data in your sandbox",
      body: [
        "Your repositories, prompts, conversation history, voice transcriptions, terminal sessions, build logs, artifacts, access tokens and account credentials are stored in the sandbox container you run. You control that server, who can reach it and how long anything is kept.",
        "Voice prompts are transcribed inside your sandbox. Usage statistics shown in the app are computed from data in your sandbox and aren't sent to us.",
      ],
    },
    {
      id: "apps",
      title: "Data on your devices",
      body: [
        "The apps store the settings they need to connect to your sandbox, such as its address and access token, on your device. Tokens are kept in the platform's secure storage where available.",
        "The apps may ask for permissions such as notifications or the microphone. Each permission is used only for the feature that asks for it, and you can revoke it at any time in your device settings.",
      ],
    },
    {
      id: "notifications",
      title: "Notifications",
      body: [
        "Notifications, including Live Activities, are delivered through your device platform's push service: Apple Push Notification service on Apple devices and Firebase Cloud Messaging on Android. To deliver them, a device push token and the notification text, such as a run title or a short status, pass through that service.",
        "You can turn notifications off at any time in your device settings. Approval requests still appear in the in-app inbox.",
      ],
    },
    {
      id: "third-party",
      title: "Third-party services",
      body: [
        "Tesseract connects to services that you choose and sign in to yourself, such as Claude by Anthropic, Tailscale, GitHub and Docker. When your sandbox sends a prompt to Claude, pushes to GitHub or pulls an image, that data goes directly from your sandbox to that service under its own privacy policy, not through us.",
        "App stores and release hosts, such as the App Store, Google Play and GitHub Releases, may collect information when you download Tesseract, under their own policies.",
      ],
    },
    {
      id: "website",
      title: "This website",
      body: [
        "This website has no analytics, no advertising, no cookies and no forms. Fonts are served from this site, not from a third party. The support page doesn't store anything you type.",
        "Like any web server, the host serving this site may keep standard request logs, such as IP address, browser and the page requested, for security and operations.",
      ],
    },
    {
      id: "support",
      title: "When you contact us",
      body: [
        "If you open a GitHub issue or email us, we receive what you choose to send. GitHub issues are public, so remove tokens, secrets and private code from logs and screenshots before posting. We use support messages only to help you.",
      ],
    },
    {
      id: "security",
      title: "Security",
      body: [
        "The sandbox is reachable only over your Tailscale network, which is encrypted end to end with WireGuard, and every request to it is authenticated with a token. Keeping the host, the container and your tailnet secure is your responsibility, as described in the Terms of Use.",
      ],
    },
    {
      id: "deletion",
      title: "Deleting your data",
      body: [
        "Because your data lives on your infrastructure, you can delete it yourself at any time: remove the sandbox container and its volumes, and uninstall the apps. Data held by third-party services you connected is managed through those services. To delete an account, see /delete-account.",
      ],
    },
    {
      id: "children",
      title: "Children",
      body: [
        "Tesseract is a developer tool and isn't directed at children under 13. We don't knowingly collect personal information from children.",
      ],
    },
    {
      id: "changes",
      title: "Changes to this policy",
      body: [
        "We may update this policy from time to time. When we do, we'll change the date at the top of this page. Significant changes will be noted in the release notes.",
      ],
    },
    {
      id: "contact",
      title: "Contact",
      body: ["Questions about privacy? Reach us through the support page."],
    },
  ],
} satisfies LegalDoc;
