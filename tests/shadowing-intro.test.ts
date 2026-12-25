import { describe, expect, it } from "vitest";
import en from "@/messages/en.json";
import zh from "@/messages/zh-Hant.json";

/** Shadowing's intro names the practice's own threshold (D293). */
describe("shadowing's intro", () => {
  it("names the threshold, not a fixed 70%", () => {
    for (const messages of [zh, en]) {
      expect(messages.shadowing.intro).toContain("{min}%");
      expect(messages.shadowing.intro).not.toMatch(/七成|70%/);
    }
  });
});
