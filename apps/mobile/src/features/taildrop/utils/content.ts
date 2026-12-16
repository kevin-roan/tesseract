export const TAILDROP_COPY = {
  sendFile: "Send file",
  sendFileSubtitle: (name: string) => `To ${name} with Taildrop`,
  sending: (name: string) => `Sending ${name}…`,
  sent: (name: string, target: string) => `Sent ${name} to ${target}`,
  screenTitle: "Received files",
  screenSubtitle: "Sent to this phone with Taildrop",
  newTitle: "New",
  savedTitle: "On this phone",
  empty: "Nothing yet. Send a file to this phone from Tesseract on your computer, or from any device on your tailnet.",
  open: "Open",
  deleteTitle: (name: string) => ({
    title: `Delete ${name}?`,
    message: "The file is removed from this phone.",
    confirmLabel: "Delete",
    destructive: true,
  }),
  sharingUnavailable: "Sharing isn't available on this device.",
} as const;
