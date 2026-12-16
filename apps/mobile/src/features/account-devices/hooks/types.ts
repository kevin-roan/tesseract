import type { ClaimCredentials } from "../services/claim";
import type { Computer } from "../utils/computers";

/** Where the computers come from: the account service, or probed peers of the user's own tailnet. */
export type ComputerSource = {
  active: boolean;
  running: boolean;
  ownerId: string | null;
  credentials: ClaimCredentials | null;
  computers: Computer[];
  loading: boolean;
  error: string | null;
  refresh: () => void;
};
