export const PROVIDERS_LABELS = {
  title: "Providers",
  description: "The coding agents your chats can run on.",
  add: "Add provider",
  refresh: "Check all providers again",
  checked: (ago: string) => `Checked ${ago} ago`,
  checkedNow: "Checked just now",
  checking: "Checking…",
  loading: "Loading providers…",
  offlineTitle: "Not connected",
  outdatedTitle: "Tesseract is too old for providers",
  outdated: "The active Tesseract has no provider settings yet. Update it, then open this page again.",
  failedTitle: "Couldn't load the providers",
  retry: "Try again",
  saveFailed: (error: string) => `Couldn't save the provider: ${error}`,
  linkFailed: (error: string) => `Couldn't open the link: ${error}`,
  save: "Save",
  revert: "Revert",
} as const;

export const DEFAULT_LABELS = {
  title: "Default for new chats",
  description: "Used when a chat doesn't pick its own.",
  provider: "Provider",
  model: "Model",
  effort: "Effort",
  cliDefault: "Default",
  noProvider: "Turn on a provider to choose a default.",
} as const;

export const LIST_LABELS = {
  title: "Providers",
  enable: (name: string) => `Use ${name}`,
  version: (version: string) => (/^\d/.test(version) ? `v${version}` : version),
} as const;

export const STATUS_LABELS = {
  title: "Status",
  refresh: (name: string) => `Check ${name} again`,
  version: "Version",
  path: "Command in use",
  install: "Install",
  installHint: "Run this where Tesseract runs, then check again.",
  login: "Sign in",
  loginHint: "Run this where Tesseract runs, then check again.",
  copyCommand: "Copy command",
  docs: "Documentation",
  openDocs: "Open",
  docsFor: (name: string) => `Setup and usage of ${name}`,
  claudeAccounts: "Claude accounts",
  claudeAccountsHint: "Accounts, sign-in and the long-lived token have their own page.",
  openClaude: "Open Claude settings",
} as const;

export const IDENTITY_LABELS = {
  title: "Name and color",
  name: "Name",
  id: "ID",
  accent: "Accent color",
  noAccent: "No color",
  customAccent: "Custom color",
} as const;

export const API_KEY_LABELS = {
  title: "API key",
  description: (variable: string) => `Signs in with a key instead of the CLI's own login. Kept as the secret ${variable}.`,
  field: "Key",
  saved: "A key is saved. Enter a new one to replace it.",
  missing: "No key saved",
  placeholder: "Paste a key",
  savedPlaceholder: "Saved",
  remove: "Remove key",
} as const;

export const RUNTIME_LABELS = {
  title: "Runtime",
  description: "How the CLI is started. Empty fields use its defaults.",
  binaryPath: "Binary path",
  binaryPathHint: "Path or name of the CLI",
  homePath: "Home path",
  homePathHint: (variable: string | null) => (variable ? `Its own config folder, passed as ${variable}` : "Its own config folder"),
  homePathPlaceholder: "CLI default",
  launchArgs: "Launch arguments",
  launchArgsHint: "Added to every run, one per line",
} as const;

export const ENV_LABELS = {
  title: "Environment variables",
  description: "Set for every run of this provider.",
  empty: "No variables",
  add: "Add variable",
  name: "Variable name",
  value: (name: string) => (name ? `Value of ${name}` : "Variable value"),
  namePlaceholder: "NAME",
  valuePlaceholder: "Value",
  savedPlaceholder: "Saved",
  secret: "Secret",
  remove: (name: string) => (name ? `Remove ${name}` : "Remove variable"),
  errors: {
    name: "Use letters, digits and _, not starting with a digit.",
    duplicate: "This variable is already in the list.",
    apiKey: "Use the API key field for this variable.",
    value: "Enter a value.",
    savedValue: "Enter the value again: a saved secret can't be read back.",
  },
} as const;

export const MODEL_LABELS = {
  title: "Models",
  count: (shown: number, total: number) => (shown === total ? `${total} models` : `${shown} of ${total} models shown in pickers`),
  one: "1 model",
  empty: "No models yet. They are listed once the provider is ready.",
  filter: "Filter models",
  noMatches: "No models found",
  showAll: "Show all",
  hideAll: "Hide all",
  showMatches: "Show matches",
  hideMatches: "Hide matches",
  more: (count: number) => `Show ${count} more`,
  custom: "Custom",
  hidden: "Hidden",
  efforts: (levels: readonly string[]) => `Effort: ${levels.join(", ")}`,
  favorite: (model: string) => `Favorite ${model}`,
  show: (model: string) => `Show ${model} in pickers`,
  up: (model: string) => `Move ${model} up`,
  down: (model: string) => `Move ${model} down`,
  remove: (model: string) => `Remove ${model}`,
  addTitle: "Custom model",
  addHint: "A model the CLI doesn't list",
  addPlaceholder: "Model ID",
  opencodePlaceholder: "provider/model",
  add: "Add",
  errors: { invalid: "This isn't a valid model ID.", opencode: "Use provider/model.", duplicate: "This model is already in the list." },
} as const;

export const REMOVE_LABELS = {
  deleteTitle: "Delete provider",
  deleteHint: "Its settings and secrets are removed. Its chats stay.",
  delete: "Delete…",
  deleteHeading: (name: string) => `Delete ${name}?`,
  deleteBody: "Its settings and saved secrets are removed. Its chats stay, but can't be continued with it.",
  deleteConfirm: "Delete provider",
  resetTitle: "Reset to defaults",
  resetHint: "Clears its runtime, variables, secrets and model choices.",
  reset: "Reset…",
  resetHeading: (name: string) => `Reset ${name} to its defaults?`,
  resetBody: "Its runtime settings, variables, saved secrets and model choices are cleared. You stay signed in to the CLI itself.",
  resetConfirm: "Reset provider",
  cancel: "Cancel",
} as const;

export const ADD_LABELS = {
  title: "Add provider",
  subtitle: "Another setup of an agent, such as a second account.",
  agent: "Agent",
  name: "Name",
  namePlaceholder: (agent: string) => `${agent} Work`,
  id: "ID",
  idHint: "Lowercase letters, digits and dashes. It can't be changed later.",
  submit: "Add provider",
  cancel: "Cancel",
  errors: {
    name: "Enter a name.",
    id: "Start with a letter; use lowercase letters, digits and dashes.",
    taken: "This ID is already used.",
  },
} as const;
