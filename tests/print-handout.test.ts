import { describe, expect, it } from "vitest";
import { printRoute } from "@/lib/print-handout";

const CHROME =
  "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36";
const SAFARI =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1";

describe("printRoute (D308)", () => {
  it("prints in an ordinary browser", () => {
    expect(printRoute(CHROME, false)).toBe("print");
    expect(printRoute(SAFARI, false)).toBe("print");
  });

  it("opens its own tab inside a frame (the extension's panel)", () => {
    expect(printRoute(CHROME, true)).toBe("newTab");
  });

  it("asks for a real browser inside chat and social apps", () => {
    expect(printRoute(`${SAFARI} Line/14.19.0`, false)).toBe("inApp");
    expect(printRoute(`${CHROME} [FBAN/FB4A;FBAV/450.0]`, false)).toBe("inApp");
    expect(printRoute(`${SAFARI} Instagram 350.0`, false)).toBe("inApp");
  });
});
