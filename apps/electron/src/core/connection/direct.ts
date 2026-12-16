import type { ConnectionConfig, ConnectionInput } from "../../shared/contracts/connection";
import type { ConfigData } from "../config";
import { DIRECT_ADOPTED_KEY, DIRECT_MACHINE_KEY, DIRECT_NOTICE_KEY, LOCAL_MACHINE_KEY, MACHINES_KEY, SEALED_TOKEN_KEY, TOKEN_KEY } from "./constants";
import { isLoopbackUrl } from "../master-host/model";
import { findMachine, rememberMachine } from "./machines";
import { fileConnection, hasSealedToken, storeConnection, type TokenCipher } from "./token-vault";

type StoredMachine = ConfigData & { url: string };

function machines(data: ConfigData): StoredMachine[] {
  const list = data[MACHINES_KEY];
  return Array.isArray(list) ? list.filter((item): item is StoredMachine => typeof item === "object" && item !== null && typeof item.url === "string") : [];
}

export function directMachineUrl(data: ConfigData): string | null {
  return machines(data).find((item) => item[DIRECT_MACHINE_KEY] === true)?.url ?? null;
}

export function hasOtherMachines(data: ConfigData): boolean {
  return machines(data).some((item) => item[DIRECT_MACHINE_KEY] !== true);
}

export function isDirectConnection(data: ConfigData, config: Pick<ConnectionConfig, "apiUrl"> | null): boolean {
  return config !== null && config.apiUrl === directMachineUrl(data);
}

/** The local sandbox this computer was moved away from, until the user has answered the notice. */
export function directNotice(data: ConfigData): string | null {
  const id = data[DIRECT_NOTICE_KEY];
  return typeof id === "string" && id ? id : null;
}

export function dismissDirectNotice(data: ConfigData): ConfigData {
  if (!(DIRECT_NOTICE_KEY in data)) return data;
  const next = { ...data };
  delete next[DIRECT_NOTICE_KEY];
  return next;
}

export interface AdoptDirectOptions {
  active: ConnectionConfig | null;
  localSandbox: ConnectionConfig | null;
  cipher: TokenCipher | null;
  sealWith: TokenCipher | null;
}

function rememberDirect(data: ConfigData, input: ConnectionInput, previousUrl: string | null, sealWith: TokenCipher | null): ConfigData {
  const list = machines(data);
  const previous = list.find((item) => item.url === previousUrl) ?? list.find((item) => item.url === input.apiUrl);
  const kept = previousUrl && previousUrl !== input.apiUrl ? list.filter((item) => item.url !== previousUrl) : list;
  const name = typeof previous?.name === "string" ? previous.name : null;
  const next = rememberMachine({ ...data, [MACHINES_KEY]: kept }, { ...input, name }, sealWith, { local: false });
  return {
    ...next,
    [MACHINES_KEY]: machines(next).map((item) => {
      if (item.url === input.apiUrl) return { ...item, ...(name ? { name } : {}), [LOCAL_MACHINE_KEY]: true, [DIRECT_MACHINE_KEY]: true };
      const { [DIRECT_MACHINE_KEY]: _dropped, ...rest } = item;
      return rest;
    }),
  };
}

function isLocalSandbox(data: ConfigData, active: ConnectionConfig, localSandbox: ConnectionConfig | null): boolean {
  if (active.source === "docker" || active.apiUrl === localSandbox?.apiUrl) return true;
  return machines(data).some((item) => item.url === active.apiUrl && item[LOCAL_MACHINE_KEY] === true);
}

/** Saved url and sealed token that this process can't unseal: still the user's connection. */
function unreadableConnection(data: ConfigData, cipher: TokenCipher | null): string | null {
  const url = typeof data.url === "string" ? data.url.trim() : "";
  return url && hasSealedToken(data) && !fileConnection(data, cipher) ? url : null;
}

export function shouldActivateDirect(data: ConfigData, input: Pick<ConnectionInput, "apiUrl">, options: Omit<AdoptDirectOptions, "sealWith">): boolean {
  const { active, localSandbox, cipher } = options;
  const unreadable = unreadableConnection(data, cipher);
  if (unreadable) return unreadable === input.apiUrl || unreadable === directMachineUrl(data);
  if (!active) return true;
  if (active.source === "env") return false;
  if (active.apiUrl === input.apiUrl || isDirectConnection(data, active)) return true;
  return data[DIRECT_ADOPTED_KEY] !== true && isLocalSandbox(data, active, localSandbox);
}

/** The flat connection as a machine entry, token kept as it is stored. */
function currentEntry(data: ConfigData): ConfigData {
  const entry: ConfigData = { url: data.url, [LOCAL_MACHINE_KEY]: true };
  for (const key of ["name", "pairingUrl", TOKEN_KEY, SEALED_TOKEN_KEY]) if (typeof data[key] === "string") entry[key] = data[key];
  return entry;
}

function keepCurrent(data: ConfigData, current: ConnectionConfig): ConfigData {
  const list = machines(data);
  const saved = list.find((item) => item.url === current.apiUrl);
  const entry = { ...saved, ...currentEntry({ ...data, url: current.apiUrl }) };
  return { ...data, [MACHINES_KEY]: saved ? list.map((item) => (item === saved ? entry : item)) : [...list, entry] };
}

/** Saves the host workspace controller as the direct machine; the connection moves to it at most once away from a local sandbox. */
export function adoptDirect(data: ConfigData, input: ConnectionInput, options: AdoptDirectOptions): ConfigData {
  const { active, localSandbox, cipher, sealWith } = options;
  const remembered = rememberDirect(data, input, directMachineUrl(data), sealWith);
  const activate = shouldActivateDirect(data, input, options);
  // A loopback connection may turn out to be the local sandbox once Docker answers: decide on a later launch.
  const undecided = !activate && active !== null && localSandbox === null && isLoopbackUrl(active.apiUrl);
  let adopted: ConfigData = undecided ? remembered : { ...remembered, [DIRECT_ADOPTED_KEY]: true };
  if (!activate) return adopted;
  const current = fileConnection(data, cipher);
  if (current && !isDirectConnection(data, current) && current.apiUrl !== input.apiUrl) adopted = keepCurrent(adopted, current);
  const keepName = current?.apiUrl === input.apiUrl ? current.name : null;
  if (active && active.apiUrl !== input.apiUrl && !isDirectConnection(data, active)) adopted = { ...adopted, [DIRECT_NOTICE_KEY]: active.apiUrl };
  return storeConnection(adopted, { ...input, name: keepName }, sealWith);
}

/** The connection of the local machine `id`: the discovered sandbox only when it is that one. */
export function savedLocalConnection(data: ConfigData, id: string, localSandbox: ConnectionConfig | null, cipher: TokenCipher | null): ConnectionConfig | null {
  return localSandbox?.apiUrl === id ? localSandbox : findMachine(data, id, cipher);
}

/** A machine to store as local: discovered or stored as such; a loopback address alone can be a tunnel. */
export function isKnownLocal(data: ConfigData, url: string, localSandbox: ConnectionConfig | null): boolean {
  return url === localSandbox?.apiUrl || machines(data).some((item) => item.url === url && item[LOCAL_MACHINE_KEY] === true);
}
