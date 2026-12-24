import * as Device from "expo-device";
import type { QueryClient } from "@tanstack/react-query";
import type { FetchLike } from "@tesseract/client";

import { accountApi, type AccountApi } from "@/features/account/api/client";
import { pairHost } from "@/features/host-shell/api/pairing";
import { useHostStore } from "@/features/host-shell/store/host-store";
import { pairSandbox } from "@/features/sandbox/api/pairing";
import { removePairedSandbox } from "@/features/sandbox/api/removal";
import { useSandboxStore } from "@/features/sandbox/store/sandbox-store";
import type { PairedSandbox } from "@/features/sandbox/types";
import { TailnetUnavailableError, isTailnetAvailable, tailnetClaimFetch } from "@/features/tailnet";

import { TAILNET_CLAIM, claimController, type ClaimBody } from "../api/claim";
import { CLAIM_INVALID_RESPONSE_CODE, CLAIM_NO_ADDRESS_CODE, ClaimError, describeClaimError } from "../api/errors";
import { useClaimsStore, type ClaimedMachine } from "../store/claims-store";
import { baseUrlOf, claimClientName, isTailnetOwner, type ClaimStep, type Computer } from "../utils/computers";

/** How the phone proves it may pair: an account-service session (ADR 0016) or its tailnet identity (ADR 0017). */
export type ClaimCredentials = { mode: "account"; token: string; api?: AccountApi } | { mode: "tailnet" };

export type ClaimContext = {
  /** Who the claims belong to: the account id, or `tailnet:<login>`; sign-out forgets them by owner. */
  ownerId: string;
  credentials: ClaimCredentials;
  activate?: boolean;
  clientName?: string;
  fetch?: FetchLike;
};

/** `hostShellError`: the computer was saved but an optional service of it (host shell, its sandbox) could not be claimed. */
export type ClaimOutcome = { sandbox: PairedSandbox; hostShellError: unknown };

async function claimBody(computer: Computer, step: ClaimStep, context: ClaimContext, clientName: string): Promise<ClaimBody> {
  const { credentials } = context;
  if (credentials.mode === "tailnet") return TAILNET_CLAIM;
  if (!computer.accountDeviceId) throw new ClaimError(0, CLAIM_INVALID_RESPONSE_CODE, "This computer is not on the account");
  const api = credentials.api ?? accountApi();
  const { assertion } = await api.deviceAssertion(credentials.token, { deviceId: computer.accountDeviceId, service: step.service, clientName });
  return { assertion };
}

/** Tailnet claims are posted by the node itself (`tailnetClaimFetch`), never through a loopback forward. */
function claimFetch(context: ClaimContext): FetchLike | undefined {
  return context.fetch ?? (context.credentials.mode === "tailnet" ? tailnetClaimFetch : undefined);
}

/**
 * Same owner = paired: trades an assertion (account) or the tailnet identity for a device token per service of the
 * computer, then saves it through the same code path as a scanned pairing code.
 */
export async function claimComputer(computer: Computer, context: ClaimContext): Promise<ClaimOutcome> {
  if (!isTailnetAvailable()) throw new TailnetUnavailableError();
  const clientName = context.clientName ?? claimClientName(Device.deviceName);
  const claims = useClaimsStore.getState();
  await claims.hydrate();
  let sandbox: PairedSandbox | null = null;
  let localSandbox: PairedSandbox | null = null;
  let workspace: PairedSandbox | null = null;
  let hostShellError: unknown = null;

  for (const step of computer.steps) {
    try {
      const baseUrl = baseUrlOf(step.host ?? computer.host, step.port);
      if (!baseUrl) throw new ClaimError(0, CLAIM_NO_ADDRESS_CODE, "The computer has no tailnet address");
      if (step.service === "host-shell" && !sandbox) continue;
      const claim = await claimController(baseUrl, await claimBody(computer, step, context, clientName), { fetch: claimFetch(context) });
      const pairing = { baseUrl, token: claim.token, name: claim.name.trim() || computer.hostname };
      if (step.service === "host-shell" && sandbox) {
        await pairHost(pairing, sandbox.id);
      } else {
        sandbox = await pairSandbox(pairing, (input) =>
          useSandboxStore.getState().addSandbox(input, { activate: context.activate ?? true }),
        );
        if (step.service === "sandbox") localSandbox = sandbox;
        else workspace = sandbox;
      }
      claims.record({
        nodeId: computer.id,
        accountId: context.ownerId,
        service: step.service,
        sandboxId: sandbox.id,
        deviceId: claim.deviceId,
        claimedAt: new Date().toISOString(),
      });
    } catch (error) {
      if (step.required) throw error;
      hostShellError = error;
    }
  }

  if (!sandbox) throw new ClaimError(0, CLAIM_INVALID_RESPONSE_CODE, "Nothing on this node can be claimed");
  if (localSandbox && workspace && localSandbox.id !== workspace.id) {
    await useHostStore.getState().hydrate();
    useHostStore.getState().linkWorkspace(localSandbox.id, workspace.id);
  }
  return { sandbox, hostShellError };
}

/** Runs a claim and keeps its progress and error per computer in the claims store, for every screen showing it. */
export async function connectComputer(computer: Computer, context: ClaimContext): Promise<ClaimOutcome | null> {
  const { attempts, setAttempt } = useClaimsStore.getState();
  if (attempts[computer.id]?.status === "claiming") return null;
  setAttempt(computer.id, { status: "claiming" });
  try {
    const outcome = await claimComputer(computer, context);
    setAttempt(computer.id, null);
    return outcome;
  } catch (error) {
    setAttempt(computer.id, { status: "error", message: describeClaimError(error) });
    return null;
  }
}

async function forgetClaims(dropped: readonly ClaimedMachine[], queryClient?: QueryClient): Promise<void> {
  if (dropped.length === 0) return;
  await useSandboxStore.getState().hydrate();
  const saved = new Set(useSandboxStore.getState().sandboxes.map(({ id }) => id));
  const computers = new Set(dropped.filter((claim) => claim.service !== "host-shell").map((claim) => claim.sandboxId));
  for (const claim of dropped) {
    if (claim.service === "host-shell" && !computers.has(claim.sandboxId)) {
      await useHostStore.getState().forget(claim.sandboxId).catch(() => undefined);
    }
  }
  for (const sandboxId of computers) {
    if (saved.has(sandboxId)) await removePairedSandbox(sandboxId, queryClient).catch(() => undefined);
  }
}

/**
 * Forgets the computers saved through account claims, except those of `keepAccountId`: their device tokens leave this
 * phone with the saved entries. Host shells claimed onto a computer paired another way only lose the host shell pairing.
 * Claims made through the tailnet identity are left alone; `forgetTailnetClaims` drops those.
 */
export async function forgetClaimedMachines(keepAccountId?: string, queryClient?: QueryClient): Promise<void> {
  const store = useClaimsStore.getState();
  await store.hydrate();
  await forgetClaims(store.takeWhere((owner) => !isTailnetOwner(owner) && owner !== keepAccountId), queryClient);
}

/** Forgets the computers claimed through a Tailscale login (all, or every login but `keepOwnerId`). */
export async function forgetTailnetClaims(keepOwnerId?: string, queryClient?: QueryClient): Promise<void> {
  const store = useClaimsStore.getState();
  await store.hydrate();
  await forgetClaims(store.takeWhere((owner) => isTailnetOwner(owner) && owner !== keepOwnerId), queryClient);
}
