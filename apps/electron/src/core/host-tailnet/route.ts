import { restPaths } from "@tesseract/protocol";
import { HOST_TAILNET } from "./constants";

/** How this app reaches its node's tailnet, which the OS has no route to: the node's `--proxy` (native/tailnet). */
export interface TailnetRoute {
  /** The tailnet's MagicDNS suffix, without dots around it. */
  suffix: string;
  proxy: TailnetProxy;
}

export interface TailnetProxy {
  port: number;
  /** Lets this process claim through the proxy. */
  secret: string;
}

interface DispatchOptions {
  origin?: string | URL;
  path: string;
  headers?: unknown;
}

interface Dispatcher {
  dispatch(options: DispatchOptions, handler: unknown): boolean;
}

const DISPATCHERS = ["undici.globalDispatcher.1", "undici.globalDispatcher.2"].map((name) => Symbol.for(name));

const proxyAddress = (proxy: TailnetProxy): string => `${HOST_TAILNET.loopback}:${proxy.port}`;

export function tailnetRoute(suffix: string | null | undefined, proxy: TailnetProxy | null): TailnetRoute | null {
  const name = suffix?.replace(/^\.+|\.+$/g, "").toLowerCase();
  return name && proxy ? { suffix: name, proxy } : null;
}

export function sameRoute(a: TailnetRoute | null, b: TailnetRoute | null): boolean {
  return a?.suffix === b?.suffix && a?.proxy.port === b?.proxy.port && a?.proxy.secret === b?.proxy.secret;
}

export function routesThrough(route: TailnetRoute | null, origin: URL): route is TailnetRoute {
  return route !== null && origin.protocol === "http:" && origin.hostname.replace(/\.$/, "").endsWith(`.${route.suffix}`);
}

function withSecret(headers: unknown, secret: string): unknown {
  const extra = [HOST_TAILNET.proxySecretHeader, secret];
  if (Array.isArray(headers)) return [...(headers as unknown[]), ...extra];
  return { ...(headers as Record<string, string> | undefined), [extra[0]!]: secret };
}

export function routeDispatch(options: DispatchOptions, route: TailnetRoute | null): DispatchOptions {
  if (!options.origin || !route) return options;
  const origin = new URL(options.origin);
  if (!routesThrough(route, origin)) return options;
  const claim = options.path === restPaths.authClaim();
  return {
    ...options,
    origin: `http://${proxyAddress(route.proxy)}`,
    path: `${origin.origin}${options.path}`,
    ...(claim ? { headers: withSecret(options.headers, route.proxy.secret) } : {}),
  };
}

/** Sends this process's `fetch` and `WebSocket` traffic for the tailnet through the node; the rest is untouched. */
export async function installTailnetDispatcher(current: () => TailnetRoute | null): Promise<void> {
  // Node creates its global dispatcher on the first fetch.
  await fetch("data:,");
  const scope = globalThis as unknown as Record<symbol, Dispatcher | undefined>;
  for (const key of DISPATCHERS) {
    const base = scope[key];
    if (!base) continue;
    scope[key] = new Proxy(base, {
      get(target, name) {
        if (name === "dispatch") return (options: DispatchOptions, handler: unknown) => target.dispatch(routeDispatch(options, current()), handler);
        const value: unknown = Reflect.get(target, name, target);
        return typeof value === "function" ? (value.bind(target) as unknown) : value;
      },
    });
  }
}

/** The same routing for Chromium sessions. `fallback` is the PAC result for everything else (the system proxy's). */
export function tailnetPacScript(route: TailnetRoute, fallback: string): string {
  return `function FindProxyForURL(url, host) {
  if (/^(http|ws):/i.test(url) && dnsDomainIs(host.toLowerCase(), ${JSON.stringify(`.${route.suffix}`)})) return ${JSON.stringify(`PROXY ${proxyAddress(route.proxy)}`)};
  return ${JSON.stringify(fallback)};
}`;
}
