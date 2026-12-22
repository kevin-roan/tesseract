export const INPUT_LABELS = {
  noXdotool: "Control needs xdotool. Install it with your package manager, then reopen Tesseract.",
  noDisplay: "Control needs an X11 display and DISPLAY is not set.",
  noYdotool: "Control on Wayland needs ydotool with a running ydotoold, or an X11 session.",
  noYdotoolSocket: (path: string) => `Control on Wayland needs ydotoold: its socket ${path} is missing or not writable for you.`,
  noAccessibility: "Allow Tesseract under System Settings › Privacy & Security › Accessibility to control this Mac.",
  helperFailed: (reason: string) => `The input helper could not start: ${reason}`,
  helperExited: "the helper exited",
  helperTimeout: "the helper did not answer",
} as const;
