import { createServer, type IncomingMessage } from "node:http";
import type { AddressInfo } from "node:net";
import { runInNewContext } from "node:vm";
import { describe, expect, it } from "vitest";
import { installTailnetDispatcher, routeDispatch, tailnetPacScript, tailnetRoute, type TailnetRoute } from "./route";

const route = tailnetRoute("tail1234.ts.net.", { port: 4100, secret: "s3cret" })!;

describe("tailnet route", () => {
  it("needs both a suffix and a proxy", () => {
    expect(route.suffix).toBe("tail1234.ts.net");
    expect(tailnetRoute(null, { port: 1, secret: "s" })).toBeNull();
    expect(tailnetRoute("tail1234.ts.net", null)).toBeNull();
  });

  it("rewrites plain http requests for the tailnet only", () => {
    const options = { origin: "http://studio-host.tail1234.ts.net:7702", path: "/v1/health", headers: ["accept", "*/*"] };
    expect(routeDispatch(options, route)).toEqual({ ...options, origin: "http://127.0.0.1:4100", path: `${options.origin}/v1/health` });
    expect(routeDispatch(options, null)).toBe(options);
    for (const origin of ["https://studio-host.tail1234.ts.net", "http://127.0.0.1:7702", "http://eviltail1234.ts.net", "http://a.tail9999.ts.net"]) {
      const other = { origin, path: "/" };
      expect(routeDispatch(other, route)).toBe(other);
    }
  });

  it("adds the secret to claims only", () => {
    const origin = "http://studio-host.tail1234.ts.net:7702";
    expect(routeDispatch({ origin, path: "/v1/auth/claim", headers: ["a", "b"] }, route).headers).toEqual(["a", "b", "x-tesseract-proxy-secret", "s3cret"]);
    expect(routeDispatch({ origin, path: "/v1/auth/claim", headers: { a: "b" } }, route).headers).toEqual({ a: "b", "x-tesseract-proxy-secret": "s3cret" });
    expect(routeDispatch({ origin, path: "/v1/health", headers: { a: "b" } }, route).headers).toEqual({ a: "b" });
  });

  it("answers the proxy for tailnet names in the PAC script, else the system's", () => {
    const find = (url: string): unknown =>
      runInNewContext(`${tailnetPacScript(route, "PROXY corp.example:3128")}; FindProxyForURL(${JSON.stringify(url)}, ${JSON.stringify(new URL(url).hostname)})`, {
        dnsDomainIs: (host: string, domain: string) => host.endsWith(domain),
      });
    expect(find("http://studio-host.tail1234.ts.net:7702/v1")).toBe("PROXY 127.0.0.1:4100");
    expect(find("ws://studio-host.tail1234.ts.net:7702/v1/events")).toBe("PROXY 127.0.0.1:4100");
    expect(find("https://studio-host.tail1234.ts.net/")).toBe("PROXY corp.example:3128");
    expect(find("https://example.com/")).toBe("PROXY corp.example:3128");
  });

  it("routes the process's fetch", async () => {
    const seen: IncomingMessage[] = [];
    const server = createServer((request, response) => {
      seen.push(request);
      response.end("ok");
    });
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const port = (server.address() as AddressInfo).port;
    let current: TailnetRoute | null = null;
    await installTailnetDispatcher(() => current);
    try {
      current = tailnetRoute("tail1234.ts.net", { port, secret: "s3cret" });
      const claim = await fetch("http://studio-host.tail1234.ts.net:7702/v1/auth/claim", { method: "POST", body: "{}" });
      expect(await claim.text()).toBe("ok");
      await (await fetch(`http://127.0.0.1:${port}/direct`)).text();
      expect(seen.map((request) => request.url)).toEqual(["http://studio-host.tail1234.ts.net:7702/v1/auth/claim", "/direct"]);
      expect(seen.map((request) => request.headers["x-tesseract-proxy-secret"])).toEqual(["s3cret", undefined]);
    } finally {
      current = null;
      server.closeAllConnections();
      server.close();
    }
  });
});
