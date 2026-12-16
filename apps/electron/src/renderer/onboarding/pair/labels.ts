import { PAIR_LABELS } from "../../components/PairDialog";

export const PAIR_STEP_LABELS = {
  description: {
    account: "Open Tesseract on your phone and sign in with the same Tailscale account: it finds this computer and its sandbox by itself. To pair manually, scan this code instead.",
    "signed-out": "Install Tesseract on your phone and scan this code in the app. Or go back and sign in with Tailscale, and the phone finds this computer by itself.",
    tailscale: "Install the Tesseract app and Tailscale on your phone, then scan this code in the app.",
  },
  instructions: PAIR_LABELS.instructions,
  caption: PAIR_LABELS.sandbox,
  copy: PAIR_LABELS.copy,
  copied: PAIR_LABELS.copied,
  secret: PAIR_LABELS.secret,
  invalid: PAIR_LABELS.invalid,
  retry: PAIR_LABELS.retry,
  loading: "Reading the pairing link…",
  qr: "Pairing QR code",
  localTitle: "Your phone can't reach this sandbox",
  localMessage: "It only listens on 127.0.0.1. Switch to the Tesseract Network to use it from your phone.",
  directCaption: PAIR_LABELS.direct,
  directLocalTitle: PAIR_LABELS.directLocalTitle,
  directLocalMessage: PAIR_LABELS.directLocal,
  changeReachability: "Change reachability",
} as const;
