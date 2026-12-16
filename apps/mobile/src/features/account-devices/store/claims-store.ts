import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import type { ClaimService } from "@tesseract/protocol";

import { listStorage } from "@/features/sandbox/store/list-storage";

import { CLAIMS_STORE_NAME, CLAIMS_STORE_VERSION } from "../utils/constants";

/** A controller this phone claimed through the account; `sandboxId` is the saved computer (the host shell's owner for `host-shell`). */
export type ClaimedMachine = {
  nodeId: string;
  accountId: string;
  service: ClaimService;
  sandboxId: string;
  deviceId: string;
  claimedAt: string;
};

export type ClaimAttempt = { status: "claiming" } | { status: "error"; message: string };

type PersistedClaimsState = {
  claims: ClaimedMachine[];
  /** The account whose first computer was already auto-connected, so it happens once per sign-in. */
  autoConnectedFor: string | null;
};

export type ClaimsStore = PersistedClaimsState & {
  attempts: Record<string, ClaimAttempt>;
  hydrated: boolean;
  hydrate: () => Promise<void>;
  record: (claim: ClaimedMachine) => void;
  setAttempt: (nodeId: string, attempt: ClaimAttempt | null) => void;
  markAutoConnected: (accountId: string) => void;
  /** Drops the records of the owners (account ids or `tailnet:<login>`) matching `dropOwner` and returns them. */
  takeWhere: (dropOwner: (ownerId: string) => boolean) => ClaimedMachine[];
};

let hydration: Promise<void> | null = null;

const sameClaim = (a: ClaimedMachine, b: ClaimedMachine): boolean =>
  a.nodeId === b.nodeId && a.accountId === b.accountId && a.service === b.service;

export const useClaimsStore = create<ClaimsStore>()(
  persist(
    (set, get, api) => ({
      claims: [],
      autoConnectedFor: null,
      attempts: {},
      hydrated: false,

      hydrate: () => {
        if (get().hydrated) return Promise.resolve();
        hydration ??= (async () => {
          await api.persist.rehydrate();
          set({ hydrated: true });
        })().finally(() => {
          hydration = null;
        });
        return hydration;
      },

      record: (claim) =>
        set((state) => ({ claims: [...state.claims.filter((entry) => !sameClaim(entry, claim)), claim] })),

      setAttempt: (nodeId, attempt) =>
        set((state) => {
          const attempts = { ...state.attempts };
          if (attempt) attempts[nodeId] = attempt;
          else delete attempts[nodeId];
          return { attempts };
        }),

      markAutoConnected: (accountId) => set({ autoConnectedFor: accountId }),

      takeWhere: (dropOwner) => {
        const { claims, autoConnectedFor } = get();
        set({
          claims: claims.filter((claim) => !dropOwner(claim.accountId)),
          autoConnectedFor: autoConnectedFor !== null && dropOwner(autoConnectedFor) ? null : autoConnectedFor,
          attempts: {},
        });
        return claims.filter((claim) => dropOwner(claim.accountId));
      },
    }),
    {
      name: CLAIMS_STORE_NAME,
      version: CLAIMS_STORE_VERSION,
      storage: createJSONStorage(() => listStorage),
      partialize: ({ claims, autoConnectedFor }): PersistedClaimsState => ({ claims, autoConnectedFor }),
      skipHydration: true,
    },
  ),
);
