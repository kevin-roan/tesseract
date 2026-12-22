export const ACCOUNT_FORM_LABELS = {
  server: { title: "Custom server", placeholder: "https://account.example.com" },
  advanced: {
    title: "Advanced",
    subtitle: (url: string) => `Account server: ${url}`,
  },
  notConfigured: "This build of Tesseract has no account service configured yet. To sign in, set a custom server under Advanced.",
  email: { title: "Email", placeholder: "you@example.com" },
  password: { title: "Password" },
  displayName: { title: "Name", placeholder: "Optional" },
  signIn: "Sign in",
  signUp: "Create account",
  signedIn: (who: string) => `Signed in as ${who}`,
  failed: (error: string) => `Couldn't sign in: ${error}`,
  signUpFailed: (error: string) => `Couldn't create the account: ${error}`,
  serverFailed: (error: string) => `Couldn't save the server: ${error}`,
} as const;

export const TAILSCALE_SIGN_IN_LABELS = {
  title: "Tailscale",
  signIn: "Sign in with Tailscale",
  signOut: "Sign out",
  hint: "Tailscale's page opens in your browser; sign in with Google, Apple, Microsoft or GitHub.",
  missing: "Not bundled with this build",
  off: "Off for this computer",
  tailscaleRunning: "Tailscale is running on this computer, so Tesseract uses it",
  starting: "Connecting…",
  needsLogin: "Sign in with Google, Apple, Microsoft or GitHub on Tailscale's page",
  expired: "Your sign-in expired; sign in again",
  waiting: "Waiting for you to finish signing in in the browser…",
  signedIn: (who: string, hostname: string) => `Signed in as ${who}. This computer is ${hostname}.`,
  account: (hostname: string) => `On your Tesseract account's network as ${hostname}`,
  error: "Couldn't connect",
  failed: (error: string) => `Couldn't connect: ${error}`,
  signInFailed: (error: string) => `Couldn't sign in: ${error}`,
  signOutFailed: (error: string) => `Couldn't sign out: ${error}`,
} as const;

export const PROFILE_LABELS = {
  signedOut: "Sign in",
  open: (who: string) => `Account: ${who}`,
} as const;
