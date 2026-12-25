import { session } from "electron";
import { installTailnetDispatcher, sameRoute, tailnetPacScript, type TailnetRoute } from "../../core/host-tailnet";
import { createLogger } from "../../core/log";

const log = createLogger("tailnet-route");
/** Any address outside the tailnet: asks what proxy the system uses. */
const SYSTEM_PROXY_PROBE = "https://tailscale.com";

let route: TailnetRoute | null = null;
let installed: Promise<void> | null = null;
let applying: Promise<void> = Promise.resolve();

async function applyToSession(next: TailnetRoute | null): Promise<void> {
  const target = session.defaultSession;
  await target.setProxy({ mode: "system" });
  if (!next) return;
  const fallback = await target.resolveProxy(SYSTEM_PROXY_PROBE);
  const script = tailnetPacScript(next, fallback || "DIRECT");
  await target.setProxy({ mode: "pac_script", pacScript: `data:application/x-ns-proxy-autoconfig;base64,${Buffer.from(script).toString("base64")}` });
}

/** Routes this app's traffic for the node's tailnet through the node. Resolves true once a changed route is in place. */
export async function applyTailnetRoute(next: TailnetRoute | null): Promise<boolean> {
  if (sameRoute(route, next)) return false;
  route = next;
  installed ??= installTailnetDispatcher(() => route);
  applying = Promise.all([installed, applying])
    .then(() => applyToSession(next))
    .catch((error: unknown) => log.warn(`tailnet route not applied: ${error instanceof Error ? error.message : String(error)}`));
  await applying;
  return sameRoute(route, next);
}
