/** Answers that mean "no device list here" (older controller, or not the main token): the Phones group hides. */
export const PHONES_UNSUPPORTED_STATUSES: readonly number[] = [401, 403, 404];
export const PHONES_REQUEST_TIMEOUT_MS = 15_000;
export const PHONES_QUERY_KEY = "phones";
