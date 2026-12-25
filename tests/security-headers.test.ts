import { describe, expect, it } from "vitest";
import {
  contentSecurityPolicy,
  createNonce,
  SECURITY_HEADERS,
} from "@/lib/security/csp";
import { EXTENSION_ID, extensionIds } from "@/lib/extension";

/** Security headers (D63). */
const directives = (policy: string) =>
  new Map(
    policy.split("; ").map((d) => {
      const [name, ...values] = d.split(" ");
      return [name, values] as const;
    }),
  );

describe("contentSecurityPolicy", () => {
  const policy = contentSecurityPolicy({
    nonce: "abc123",
    supabaseUrl: "https://project.supabase.co",
  });
  const map = directives(policy);

  it("runs only this request's scripts, and what they load", () => {
    expect(map.get("script-src")).toEqual([
      "'self'",
      "'nonce-abc123'",
      "'strict-dynamic'",
      "https://www.youtube.com",
      "https://s.ytimg.com",
    ]);
    expect(map.get("object-src")).toEqual(["'none'"]);
    expect(map.get("frame-ancestors")).toEqual([
      `chrome-extension://${EXTENSION_ID}`,
      "safari-web-extension:",
    ]);
    expect(policy).not.toContain("unsafe-eval");
  });

  it("may be framed only by our extension's side panel (D280)", () => {
    const framing = (extensions: string[]) =>
      directives(
        contentSecurityPolicy({ nonce: "n", supabaseUrl: null, extensions }),
      ).get("frame-ancestors");
    expect(framing([])).toEqual(["'none'"]);
    expect(framing(extensionIds("abcdefghijklmnopabcdefghijklmnop"))).toEqual([
      `chrome-extension://${EXTENSION_ID}`,
      "chrome-extension://abcdefghijklmnopabcdefghijklmnop",
      // Safari's ids differ per install (D304).
      "safari-web-extension:",
    ]);
    // Anything that isn't an extension id is dropped.
    expect(extensionIds("https://evil.example, *, x")).toEqual([EXTENSION_ID]);
  });

  it("allows the YouTube player and Supabase, nothing else outside", () => {
    expect(map.get("frame-src")).toEqual([
      "https://www.youtube-nocookie.com",
      "https://www.youtube.com",
    ]);
    expect(map.get("connect-src")).toEqual([
      "'self'",
      "https://project.supabase.co",
      "wss://project.supabase.co",
    ]);
    expect(map.get("media-src")).toContain("https://project.supabase.co");
    expect(map.has("upgrade-insecure-requests")).toBe(true);
  });

  it("allows eval only in development, and keeps a local Supabase on http", () => {
    const dev = contentSecurityPolicy({
      nonce: "n",
      supabaseUrl: "http://localhost:54329",
      development: true,
    });
    expect(dev).toContain("'unsafe-eval'");
    expect(dev).not.toContain("upgrade-insecure-requests");
    const e2e = contentSecurityPolicy({
      nonce: "n",
      supabaseUrl: "http://localhost:54329",
    });
    expect(e2e).not.toContain("upgrade-insecure-requests");
  });
});

describe("createNonce", () => {
  it("is fresh each time", () => {
    expect(createNonce()).not.toBe(createNonce());
    expect(createNonce()).toMatch(/^[A-Za-z0-9+/]{22}==$/);
  });
});

describe("SECURITY_HEADERS", () => {
  it("allows only the microphone among powerful features", () => {
    const permissions = SECURITY_HEADERS.find(
      (h) => h.key === "Permissions-Policy",
    )?.value;
    expect(permissions).toContain("microphone=(self)");
    expect(permissions).toContain("camera=()");
  });

  it("keeps our files from being loaded by other sites (D159)", () => {
    expect(
      SECURITY_HEADERS.find((h) => h.key === "Cross-Origin-Resource-Policy")
        ?.value,
    ).toBe("same-origin");
  });
});

describe("next.config (D158)", () => {
  it("doesn't announce the framework (X-Powered-By)", async () => {
    const { default: config } = await import("../next.config");
    expect(config.poweredByHeader).toBe(false);
  });
});
