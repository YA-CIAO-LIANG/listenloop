import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { PhotoBackgroundSettings } from "@/components/PhotoBackgroundSettings";
import { PHOTO_BACKGROUND_KEY } from "@/lib/photo-background";
import { renderWithIntl } from "../render";

const actions = vi.hoisted(() => ({
  listPhotoBackgrounds: vi.fn(),
  startPhotoUpload: vi.fn(),
  finishPhotoUpload: vi.fn(),
  removePhotoBackground: vi.fn(),
  photoBackgroundUrl: vi.fn(),
}));
vi.mock("@/app/account/photo-actions", () => actions);
const recordIntent = vi.hoisted(() => vi.fn(async () => ({ ok: true })));
vi.mock("@/app/intent-actions", () => ({ recordIntent }));

const ID = "0b5e2a8c-1111-4222-8333-944455556666";
const photo = {
  id: ID,
  url: "https://example.test/p.jpg",
  light: 0.8,
  dark: 0.7,
};

function browser() {
  return {
    prepare: vi.fn(async () => ({
      photo: new Blob(["jpeg"], { type: "image/jpeg" }),
      light: 0.8,
      dark: 0.7,
    })),
    upload: vi.fn(async () => true),
  };
}

beforeEach(() => {
  localStorage.clear();
  Object.values(actions).forEach((fn) => fn.mockReset());
  recordIntent.mockClear();
});

describe("PhotoBackgroundSettings (D309)", () => {
  it("adds a photo when the account may, and puts it in use", async () => {
    actions.listPhotoBackgrounds.mockResolvedValue({
      photos: [],
      canAdd: true,
      left: null,
    });
    actions.startPhotoUpload.mockResolvedValue({
      ok: true,
      path: `u/${ID}.jpg`,
      token: "t",
    });
    actions.finishPhotoUpload.mockResolvedValue({ ok: true, photo });
    const fake = browser();
    const { container } = renderWithIntl(
      <PhotoBackgroundSettings browser={fake} />,
    );
    await screen.findByRole("button", { name: "上傳照片" });
    const input =
      container.querySelector<HTMLInputElement>('input[type="file"]')!;
    await userEvent.upload(
      input,
      new File(["x"], "me.jpg", { type: "image/jpeg" }),
    );
    await screen.findByText("已加入並套用這張照片。");
    expect(fake.upload).toHaveBeenCalledWith(
      `u/${ID}.jpg`,
      "t",
      expect.any(Blob),
    );
    expect(actions.finishPhotoUpload).toHaveBeenCalledWith({
      path: `u/${ID}.jpg`,
      light: 0.8,
      dark: 0.7,
    });
    expect(JSON.parse(localStorage.getItem(PHOTO_BACKGROUND_KEY)!)).toEqual({
      id: ID,
      light: 0.8,
      dark: 0.7,
    });
    expect(
      (screen.getByRole("radio", { name: /照片 1/ }) as HTMLInputElement)
        .checked,
    ).toBe(true);
  });

  it("offers a place for NT$80 (coming soon) when there's none", async () => {
    actions.listPhotoBackgrounds.mockResolvedValue({
      photos: [],
      canAdd: false,
      left: 0,
    });
    renderWithIntl(<PhotoBackgroundSettings browser={browser()} />);
    await userEvent.click(
      await screen.findByRole("button", { name: /新增一張照片背景/ }),
    );
    expect(recordIntent).toHaveBeenCalledWith(
      expect.objectContaining({ step: "unlock_click", item: "bg-photo" }),
    );
    await userEvent.click(screen.getByRole("button", { name: "加入名單" }));
    expect(screen.getByText("已加入名單，推出時會通知你。")).toBeDefined();
    expect(actions.startPhotoUpload).not.toHaveBeenCalled();
  });

  it("removes a photo after confirming, and stops using it", async () => {
    localStorage.setItem(
      PHOTO_BACKGROUND_KEY,
      JSON.stringify({ id: ID, light: 0.8, dark: 0.7 }),
    );
    actions.listPhotoBackgrounds.mockResolvedValue({
      photos: [photo],
      canAdd: false,
      left: 0,
    });
    actions.removePhotoBackground.mockResolvedValue({ ok: true });
    renderWithIntl(<PhotoBackgroundSettings browser={browser()} />);
    await userEvent.click(
      await screen.findByRole("button", { name: "移除照片 1" }),
    );
    await userEvent.click(screen.getByRole("button", { name: "確定移除" }));
    await waitFor(() =>
      expect(screen.queryByRole("radio", { name: /照片 1/ })).toBeNull(),
    );
    expect(localStorage.getItem(PHOTO_BACKGROUND_KEY)).toBeNull();
    expect(screen.getByRole("button", { name: "上傳照片" })).toBeDefined();
  });

  it("says when a file can't be read", async () => {
    actions.listPhotoBackgrounds.mockResolvedValue({
      photos: [],
      canAdd: true,
      left: 1,
    });
    const fake = browser();
    fake.prepare.mockResolvedValue(null as never);
    const { container } = renderWithIntl(
      <PhotoBackgroundSettings browser={fake} />,
    );
    await screen.findByText("還可以新增 1 張");
    await userEvent.upload(
      container.querySelector<HTMLInputElement>('input[type="file"]')!,
      new File(["x"], "doc.jpg", { type: "image/jpeg" }),
    );
    expect(await screen.findByRole("alert")).toHaveProperty(
      "textContent",
      expect.stringContaining("讀不出來"),
    );
    expect(actions.startPhotoUpload).not.toHaveBeenCalled();
  });
});
