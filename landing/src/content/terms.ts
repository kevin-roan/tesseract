import type { LegalDoc } from "@/components/legal-document";

export const terms = {
  title: "Terms of Use",
  updated: "October 16, 2026",
  lead: "These terms cover your use of the Tesseract apps, the sandbox image and this website. They are written to be read, so please do.",
  sections: [
    {
      id: "acceptance",
      title: "Accepting these terms",
      body: [
        "By downloading, installing or using Tesseract, including the mobile and desktop apps, the sandbox container image and this website (together, \"Tesseract\"), you agree to these terms. If you don't agree, don't use Tesseract.",
        "If you use Tesseract on behalf of an organization, you confirm that you are allowed to accept these terms for it.",
      ],
    },
    {
      id: "service",
      title: "What Tesseract is",
      body: [
        "Tesseract is self-hosted software. You run the sandbox on a server you control, and the apps connect to it over your own Tailscale network. We don't host your sandbox, and we don't run servers that receive your code, prompts or credentials.",
        "Features may change, and some may be added or removed between releases.",
      ],
    },
    {
      id: "responsibility",
      title: "Your sandbox, your responsibility",
      body: [
        "You are responsible for the server, network and accounts you use with Tesseract. That includes keeping the host and container updated, protecting access tokens, managing who can reach your tailnet and backing up your data.",
        "Tesseract runs commands, builds and AI agents inside your sandbox with the permissions you grant. Review what you approve, especially when using full-access modes.",
      ],
    },
    {
      id: "third-party",
      title: "Third-party services",
      body: [
        "Tesseract works with services we don't operate, such as Claude by Anthropic, Tailscale, GitHub, Docker, Apple and Google. Your use of those services is governed by their own terms and privacy policies, and you need your own account with each where required.",
        "We aren't responsible for the availability, pricing, behavior or output of third-party services.",
      ],
    },
    {
      id: "ai-output",
      title: "AI-generated output",
      body: [
        "Code, commands and other output produced by AI agents can be wrong, insecure or incomplete. You are responsible for reviewing, testing and deciding whether to ship anything Tesseract produces.",
      ],
    },
    {
      id: "acceptable-use",
      title: "Acceptable use",
      body: [
        "Don't use Tesseract to break the law, to infringe anyone's rights, to access systems you aren't authorized to access, to distribute malware or to attack or disrupt other networks or services.",
        "Don't use Tesseract in a way that violates the terms of the third-party services it connects to.",
      ],
    },
    {
      id: "data",
      title: "Your data",
      body: [
        "Your repositories, prompts, credentials and build artifacts live in the sandbox you run. You keep all rights to your content.",
        "Notifications are delivered through your device platform's push notification service. This website doesn't use forms, and the support page doesn't store anything you enter. See the Privacy Policy for details.",
      ],
    },
    {
      id: "license",
      title: "Source code and licenses",
      body: [
        "Tesseract's source code is published on GitHub. Your use of the source code is governed by the license included in the repository. Third-party components are covered by their own licenses.",
      ],
    },
    {
      id: "trademarks",
      title: "Trademarks",
      body: [
        "Claude is a trademark of Anthropic. Tailscale, Docker, Apple, iPhone, Android and other names are trademarks of their respective owners. Tesseract is an independent project and isn't affiliated with or endorsed by them.",
      ],
    },
    {
      id: "warranty",
      title: "No warranty",
      body: [
        "Tesseract is provided \"as is\" and \"as available\", without warranties of any kind, express or implied, including warranties of merchantability, fitness for a particular purpose and non-infringement. We don't promise that Tesseract will be uninterrupted, error-free or secure.",
      ],
    },
    {
      id: "liability",
      title: "Limitation of liability",
      body: [
        "To the fullest extent permitted by law, we are not liable for any indirect, incidental, special, consequential or punitive damages, or for any loss of data, code, profits or revenue, arising from your use of or inability to use Tesseract.",
        "Some jurisdictions don't allow certain limitations, so parts of this section may not apply to you.",
      ],
    },
    {
      id: "termination",
      title: "Stopping use",
      body: [
        "You can stop using Tesseract at any time by uninstalling the apps and removing the sandbox. Because Tesseract runs on your infrastructure, your data stays with you when you stop.",
      ],
    },
    {
      id: "changes",
      title: "Changes to these terms",
      body: [
        "We may update these terms from time to time. When we do, we'll change the date at the top of this page. Continuing to use Tesseract after an update means you accept the revised terms.",
      ],
    },
    {
      id: "contact",
      title: "Contact",
      body: ["Questions about these terms? Reach us through the support page."],
    },
  ],
} satisfies LegalDoc;
