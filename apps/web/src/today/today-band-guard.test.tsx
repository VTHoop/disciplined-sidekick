import { act, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createFakeEntries, sampleEntry, sampleItem } from "./fake-entries";
import type { SharedTargets } from "./shared-targets";
import { loaded, pillar, renderToday, setNow } from "./test-utils";

// Captures the shared targets the app makes, so a test can change them while Today is mounted.
const made = vi.hoisted(() => ({ shared: null as SharedTargets | null }));
vi.mock("./shared-targets", async (importOriginal) => {
  const original = await importOriginal<typeof import("./shared-targets")>();
  return {
    ...original,
    createSharedTargets: (
      ...args: Parameters<typeof original.createSharedTargets>
    ) => {
      made.shared = original.createSharedTargets(...args);
      return made.shared;
    },
  };
});

afterEach(() => vi.useRealTimers());

describe("a band whose target is cleared", () => {
  it("falls back to nothing on: no pressed band, no meters, the invitation caption", async () => {
    setNow(2026, 10, 30);
    renderToday({
      entries: createFakeEntries({
        "2026-10-30": [sampleEntry({ items: [sampleItem()] })],
      }),
    });
    await loaded();
    const user = userEvent.setup();
    const protein = () => pillar("protein").querySelector("button");
    await user.click(protein() as HTMLButtonElement);
    expect(document.querySelectorAll("[data-meter]")).toHaveLength(1);

    await act(async () => {
      await made.shared?.save("protein", null);
    });

    expect(protein()).toBeNull();
    expect(document.querySelectorAll("[aria-pressed=true]")).toHaveLength(0);
    expect(document.querySelectorAll("[data-meter]")).toHaveLength(0);
    expect(document.querySelector("[data-caption]")?.textContent).toBe(
      "Tap Protein or Fruit & veg above to see how much each food gives per calorie.",
    );
    expect(screen.getByRole("link", { name: "Set a target" })).toBeTruthy();
  });
});
