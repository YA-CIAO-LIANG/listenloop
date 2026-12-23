import { describe, expect, it } from "vitest";
import { signedChange } from "@/lib/writing/metrics";

describe("signedChange (D253)", () => {
  it("signs a rise or a fall", () => {
    expect(signedChange(5, "same")).toBe("+5");
    expect(signedChange(-3, "same")).toBe("-3");
  });
  it("uses words, not a lone 0, when nothing changed", () => {
    expect(signedChange(0, "和第 1 天一樣")).toBe("和第 1 天一樣");
  });
});
