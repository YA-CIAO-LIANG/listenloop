import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { PricingPlans } from "@/components/PricingPlans";
import { renderWithIntl } from "../render";

vi.mock("@/app/billing/play-actions", () => ({
  confirmPlayPurchase: vi.fn(),
}));

const record = vi.fn(async () => ({ ok: true as const }));
const joinWaitlist = vi.fn(async () => ({ ok: true as const }));

/** The offer opens as if back from signing in (?plan=&period=). */
function renderPlans(props: Partial<Parameters<typeof PricingPlans>[0]>) {
  return renderWithIntl(
    <PricingPlans
      signedIn
      current="free"
      joined={false}
      source="direct"
      initialLine="listening"
      record={record as never}
      joinWaitlist={joinWaitlist as never}
      open={{ line: "listening", tier: "plus", period: "month" }}
      {...props}
    />,
  );
}

describe("buying with Google Play in the Android app (D311)", () => {
  it("offers Play's sheet and says when the plan is on", async () => {
    const buyPlay = vi.fn(async () => ({ ok: true as const }));
    renderPlans({ playBilling: true, playAvailable: true, buyPlay });
    await userEvent.click(
      screen.getByRole("button", { name: "用 Google Play 訂閱" }),
    );
    expect(buyPlay).toHaveBeenCalledWith("listening_plus_month");
    expect((await screen.findByRole("status")).textContent).toContain(
      "訂閱成功",
    );
    expect(joinWaitlist).not.toHaveBeenCalled();
  });

  it("stays quiet when the sheet is closed, and explains a failure", async () => {
    const buyPlay = vi
      .fn()
      .mockResolvedValueOnce({ ok: false, reason: "cancelled" })
      .mockResolvedValueOnce({ ok: false, reason: "pending" });
    renderPlans({ playBilling: true, playAvailable: true, buyPlay });
    const button = screen.getByRole("button", { name: "用 Google Play 訂閱" });
    await userEvent.click(button);
    expect(screen.queryByRole("alert")).toBeNull();
    await userEvent.click(button);
    expect((await screen.findByRole("alert")).textContent).toContain(
      "付款還在處理中",
    );
  });

  it("points web visitors to the app and keeps the waiting list", async () => {
    renderPlans({ playBilling: true, playAvailable: false });
    expect(
      screen.getByText(/在 Android App 裡可以用 Google Play 訂閱/),
    ).toBeTruthy();
    expect(
      screen.queryByRole("button", { name: "用 Google Play 訂閱" }),
    ).toBeNull();
    expect(screen.getByRole("button", { name: "加入名單" })).toBeTruthy();
  });
});
