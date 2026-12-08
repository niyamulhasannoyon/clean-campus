import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { NextRequest } from "next/server";
import { describe, expect, it, vi } from "vitest";
import { GET, HEAD, OPTIONS, dynamic } from "@/app/api/health/route";
import {
  buildHealthHeaders,
  buildHealthProbeUrl,
  resolveAllowedHealthOrigin,
} from "@/lib/health-probe";

function makeRequest(method: string, origin?: string): NextRequest {
  const headers = new Headers();
  if (origin !== undefined) {
    headers.set("origin", origin);
  }
  return new NextRequest("https://cleancampus360.vercel.app/api/health", {
    method,
    headers,
  });
}

function loadOfflineShellScript(overrides: {
  fetchImpl: (url: string, init?: RequestInit) => Promise<unknown>;
  onAbort?: () => void;
}) {
  const htmlPath = path.resolve(process.cwd(), "capacitor-dist/index.html");
  const html = fs.readFileSync(htmlPath, "utf8");
  const scriptMatch = html.match(/<script>([\s\S]*?)<\/script>/);
  if (!scriptMatch) {
    throw new Error("Could not locate <script> block in capacitor-dist/index.html");
  }

  // Expose checkServerReachable from the IIFE for deterministic unit testing
  const instrumentedScript = scriptMatch[1].replace(
    "function checkServerReachable(targetUrl) {",
    "window.__checkServerReachable = checkServerReachable;\n        function checkServerReachable(targetUrl) {",
  );

  const listeners = new Map<string, Array<(...args: unknown[]) => void>>();
  const dummyElement = {
    disabled: false,
    textContent: "",
    classList: {
      add: vi.fn(),
      remove: vi.fn(),
      toggle: vi.fn(),
    },
    addEventListener: vi.fn((event: string, cb: (...args: unknown[]) => void) => {
      const list = listeners.get(event) ?? [];
      list.push(cb);
      listeners.set(event, list);
    }),
  };

  const clearedTimers: unknown[] = [];
  const activeTimers = new Set<ReturnType<typeof setTimeout>>();

  class MockAbortController {
    signal = { aborted: false };
    abort() {
      this.signal.aborted = true;
      overrides.onAbort?.();
    }
  }

  const sandbox: Record<string, unknown> = {
    URL,
    URLSearchParams,
    Promise,
    Date,
    Boolean,
    AbortController: MockAbortController,
    fetch: overrides.fetchImpl,
    navigator: { onLine: true },
    localStorage: {
      getItem: () => null,
      setItem: () => {},
    },
    document: {
      referrer: "",
      getElementById: () => ({ ...dummyElement }),
    },
    setTimeout: (fn: () => void, ms: number) => {
      const id = globalThis.setTimeout(fn, ms);
      activeTimers.add(id);
      return id;
    },
    clearTimeout: (id: ReturnType<typeof setTimeout>) => {
      clearedTimers.push(id);
      activeTimers.delete(id);
      globalThis.clearTimeout(id);
    },
    window: {} as Record<string, unknown>,
  };

  const win = sandbox.window as Record<string, unknown>;
  win.location = {
    search: "",
    href: "https://localhost/",
    replace: vi.fn(),
    reload: vi.fn(),
  };
  win.addEventListener = vi.fn();

  vm.runInNewContext(instrumentedScript, sandbox);

  const checkServerReachable = win.__checkServerReachable as (
    targetUrl: string,
  ) => Promise<boolean>;

  return {
    scriptSource: scriptMatch[1],
    checkServerReachable,
    clearedTimers,
    activeTimers,
  };
}

describe("health-probe helpers", () => {
  it("allows Capacitor and local dev origins and configured app origins", () => {
    const expectedAllowed = [
      "https://localhost",
      "http://localhost",
      "capacitor://localhost",
      "http://10.0.2.2:3000",
      "http://localhost:3000",
    ];

    for (const origin of expectedAllowed) {
      expect(resolveAllowedHealthOrigin(origin, {})).toBe(origin);
    }

    expect(
      resolveAllowedHealthOrigin("https://cleancampus360.vercel.app", {
        VERCEL_PROJECT_PRODUCTION_URL: "cleancampus360.vercel.app",
      }),
    ).toBe("https://cleancampus360.vercel.app");

    expect(
      resolveAllowedHealthOrigin("https://app.cleancampus.bd", {
        NEXT_PUBLIC_APP_URL: "https://app.cleancampus.bd/login",
      }),
    ).toBe("https://app.cleancampus.bd");
  });

  it("rejects untrusted or null origins", () => {
    for (const badOrigin of [
      null,
      undefined,
      "",
      "null",
      "https://evil.example",
      "https://localhost.evil.example",
      "http://localhost:8080",
    ]) {
      expect(resolveAllowedHealthOrigin(badOrigin, {})).toBeNull();
      const headers = buildHealthHeaders(badOrigin, {});
      expect(headers["Access-Control-Allow-Origin"]).toBeUndefined();
      expect(headers["Vary"]).toBe("Origin");
      expect(headers["Cache-Control"]).toBe(
        "no-store, no-cache, must-revalidate",
      );
      expect(headers["X-Content-Type-Options"]).toBe("nosniff");
    }
  });

  it("falls back safely for malformed or non-HTTP(S) targetUrl values", () => {
    expect(buildHealthProbeUrl("not-a-valid-url")).toBe(
      "https://cleancampus360.vercel.app/api/health",
    );
    expect(buildHealthProbeUrl("ftp://cleancampus360.vercel.app")).toBe(
      "https://cleancampus360.vercel.app/api/health",
    );
    expect(buildHealthProbeUrl("javascript:alert(1)")).toBe(
      "https://cleancampus360.vercel.app/api/health",
    );
    expect(buildHealthProbeUrl("capacitor://localhost")).toBe(
      "https://cleancampus360.vercel.app/api/health",
    );
    expect(
      buildHealthProbeUrl("https://cleancampus360.vercel.app/dashboard", 1700000000000),
    ).toBe("https://cleancampus360.vercel.app/api/health?_ping=1700000000000");
  });
});

describe("/api/health route handlers", () => {
  it("exports dynamic = 'force-dynamic' and has zero DB/external imports", () => {
    expect(dynamic).toBe("force-dynamic");
    const routeSource = fs.readFileSync(
      path.resolve(process.cwd(), "app/api/health/route.ts"),
      "utf8",
    );
    expect(routeSource).not.toMatch(
      /prisma|postgres|pg|redis|firebase|app-release|github|fetch\(/i,
    );
  });

  it("GET /api/health from https://localhost returns 200 JSON with strict CORS & no-store headers", async () => {
    const res = await GET(makeRequest("GET", "https://localhost"));
    expect(res.status).toBe(200);

    const body = (await res.json()) as Record<string, unknown>;
    expect(Object.keys(body).sort()).toEqual(["status", "ts"]);
    expect(body.status).toBe("ok");
    expect(typeof body.ts).toBe("number");

    expect(res.headers.get("cache-control")).toBe(
      "no-store, no-cache, must-revalidate",
    );
    expect(res.headers.get("x-content-type-options")).toBe("nosniff");
    expect(res.headers.get("access-control-allow-origin")).toBe(
      "https://localhost",
    );
    expect(res.headers.get("vary")).toBe("Origin");
    expect(res.headers.get("access-control-allow-methods")).toBe(
      "GET, HEAD, OPTIONS",
    );

    console.log(
      "[Health Probe Verified]",
      JSON.stringify({
        status: res.status,
        body,
        headers: {
          "cache-control": res.headers.get("cache-control"),
          "x-content-type-options": res.headers.get("x-content-type-options"),
          "access-control-allow-origin": res.headers.get(
            "access-control-allow-origin",
          ),
          vary: res.headers.get("vary"),
          "access-control-allow-methods": res.headers.get(
            "access-control-allow-methods",
          ),
        },
      }),
    );
  });

  it("HEAD /api/health from https://localhost returns 200 with empty body and CORS headers", async () => {
    const res = await HEAD(makeRequest("HEAD", "https://localhost"));
    expect(res.status).toBe(200);
    expect(await res.text()).toBe("");
    expect(res.headers.get("cache-control")).toBe(
      "no-store, no-cache, must-revalidate",
    );
    expect(res.headers.get("access-control-allow-origin")).toBe(
      "https://localhost",
    );
    expect(res.headers.get("vary")).toBe("Origin");
  });

  it("OPTIONS /api/health preflight from https://localhost returns 204 with CORS & no-store headers", async () => {
    const res = await OPTIONS(makeRequest("OPTIONS", "https://localhost"));
    expect(res.status).toBe(204);
    expect(await res.text()).toBe("");
    expect(res.headers.get("cache-control")).toBe(
      "no-store, no-cache, must-revalidate",
    );
    expect(res.headers.get("access-control-allow-origin")).toBe(
      "https://localhost",
    );
    expect(res.headers.get("access-control-allow-methods")).toBe(
      "GET, HEAD, OPTIONS",
    );
  });

  it("GET /api/health from untrusted origin omits Access-Control-Allow-Origin", async () => {
    const res = await GET(makeRequest("GET", "https://evil.example"));
    expect(res.status).toBe(200);
    const body = (await res.json()) as { status: string; ts: number };
    expect(body.status).toBe("ok");
    expect(typeof body.ts).toBe("number");
    expect(res.headers.get("access-control-allow-origin")).toBeNull();
    expect(res.headers.get("vary")).toBe("Origin");
  });
});

describe("capacitor-dist/index.html checkServerReachable", () => {
  it("stays strictly ES5-compatible in its inline script", () => {
    const htmlPath = path.resolve(process.cwd(), "capacitor-dist/index.html");
    const html = fs.readFileSync(htmlPath, "utf8");
    const scriptMatch = html.match(/<script>([\s\S]*?)<\/script>/);
    expect(scriptMatch).not.toBeNull();
    const script = scriptMatch![1];
    expect(script).not.toMatch(/\b(const|let)\b/);
    expect(script).not.toContain("=>");
    expect(script).not.toContain("?.");
  });

  it("resolves true only for 2xx JSON { status: 'ok' } and sends cors/no-store/omit options", async () => {
    let capturedUrl = "";
    let capturedInit: RequestInit | undefined;

    const { checkServerReachable, activeTimers, clearedTimers } =
      loadOfflineShellScript({
        fetchImpl: async (url, init) => {
          capturedUrl = url;
          capturedInit = init;
          return {
            ok: true,
            status: 200,
            headers: new Headers({ "content-type": "application/json" }),
            json: async () => ({ status: "ok", ts: 1700000000000 }),
          };
        },
      });

    const reachable = await checkServerReachable(
      "https://cleancampus360.vercel.app/dashboard",
    );
    expect(reachable).toBe(true);
    expect(capturedUrl).toMatch(
      /^https:\/\/cleancampus360\.vercel\.app\/api\/health\?_ping=\d+$/,
    );
    expect(capturedInit?.method).toBe("GET");
    expect(capturedInit?.mode).toBe("cors");
    expect(capturedInit?.cache).toBe("no-store");
    expect(capturedInit?.credentials).toBe("omit");
    expect(clearedTimers.length).toBe(1);
    expect(activeTimers.size).toBe(0);
  });

  it("resolves false on 503 Service Unavailable and clears timer", async () => {
    const { checkServerReachable, activeTimers, clearedTimers } =
      loadOfflineShellScript({
        fetchImpl: async () => ({
          ok: false,
          status: 503,
          headers: new Headers({ "content-type": "application/json" }),
          json: async () => ({ status: "error" }),
        }),
      });

    const reachable = await checkServerReachable(
      "https://cleancampus360.vercel.app",
    );
    expect(reachable).toBe(false);
    expect(clearedTimers.length).toBe(1);
    expect(activeTimers.size).toBe(0);
  });

  it("rejects captive portal 200 text/html responses", async () => {
    const { checkServerReachable, activeTimers, clearedTimers } =
      loadOfflineShellScript({
        fetchImpl: async () => ({
          ok: true,
          status: 200,
          headers: new Headers({ "content-type": "text/html; charset=utf-8" }),
          json: async () => {
            throw new Error("not json");
          },
        }),
      });

    const reachable = await checkServerReachable(
      "https://cleancampus360.vercel.app",
    );
    expect(reachable).toBe(false);
    expect(clearedTimers.length).toBe(1);
    expect(activeTimers.size).toBe(0);
  });

  it("aborts after 4500ms timeout, clears timer, and resolves false", async () => {
    vi.useFakeTimers();
    try {
      let aborted = false;
      const { checkServerReachable, activeTimers, clearedTimers } =
        loadOfflineShellScript({
          onAbort: () => {
            aborted = true;
          },
          fetchImpl: (_url, init) =>
            new Promise((_resolve, reject) => {
              const signal = init?.signal as
                | { aborted: boolean }
                | undefined;
              const checkAbort = globalThis.setInterval(() => {
                if (signal?.aborted) {
                  globalThis.clearInterval(checkAbort);
                  reject(new Error("Aborted"));
                }
              }, 100);
            }),
        });

      const promise = checkServerReachable(
        "https://cleancampus360.vercel.app",
      );
      await vi.advanceTimersByTimeAsync(4600);
      const reachable = await promise;
      expect(aborted).toBe(true);
      expect(reachable).toBe(false);
      expect(clearedTimers.length).toBe(1);
      expect(activeTimers.size).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });

  it("falls back to production /api/health when targetUrl is malformed", async () => {
    let capturedUrl = "";
    const { checkServerReachable } = loadOfflineShellScript({
      fetchImpl: async (url) => {
        capturedUrl = url;
        return {
          ok: true,
          status: 200,
          headers: new Headers({ "content-type": "application/json" }),
          json: async () => ({ status: "ok", ts: 1700000000000 }),
        };
      },
    });

    const reachable = await checkServerReachable("not-a-url");
    expect(reachable).toBe(true);
    expect(capturedUrl).toMatch(
      /^https:\/\/cleancampus360\.vercel\.app\/api\/health\?_ping=\d+$/,
    );
  });
});
