import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createFakeTargets } from "../settings/fake-targets";
import { createFakeEntries, sampleEntry, sampleItem } from "./fake-entries";
import { loaded, pillar, renderToday, setNow, TARGETS } from "./test-utils";

afterEach(() => vi.useRealTimers());

const CHICKEN = sampleItem({
  name: "chicken breast",
  kcal: 231,
  protein: 43,
  grams: 150,
  fruitVegG: 0,
});
const BERRIES = sampleItem({
  position: 1,
  name: "berries",
  kcal: 50,
  protein: 1,
  grams: 85,
  fruitVegG: 85,
  portionEstimated: true,
});

const day = (...items: ReturnType<typeof sampleItem>[]) =>
  createFakeEntries({ "2026-10-30": [sampleEntry({ items })] });

const band = (kind: "calories" | "protein" | "fruitVeg") =>
  pillar(kind).querySelector("button") as HTMLButtonElement;
const eye = (kind: "calories" | "protein" | "fruitVeg") =>
  pillar(kind).querySelector("[data-eye]");
const meters = () => [
  ...document.querySelectorAll<HTMLElement>("[data-meter]"),
];
const lanes = (m: HTMLElement) =>
  [...m.querySelectorAll<HTMLElement>("[data-lane]")].map(
    (l) => l.dataset.lane,
  );
const laneFill = (m: HTMLElement, lane: string) =>
  m.querySelector<HTMLElement>(`[data-lane="${lane}"] [data-lane-fill]`);
const caption = () => document.querySelector("[data-caption]");

async function open(opts: Parameters<typeof renderToday>[0] = {}) {
  setNow(2026, 10, 30);
  const view = renderToday({ entries: day(CHICKEN, BERRIES), ...opts });
  await loaded();
  return { ...view, user: userEvent.setup() };
}

describe("band toggles", () => {
  it("are buttons announced as not pressed, with nothing on when Today opens", async () => {
    await open();
    for (const kind of ["calories", "protein", "fruitVeg"] as const) {
      expect(band(kind).getAttribute("aria-pressed")).toBe("false");
    }
    expect(meters()).toHaveLength(0);
  });

  it("turn one band on at a time, and the band that's on off again", async () => {
    const { user } = await open();
    await user.click(band("protein"));
    expect(band("protein").getAttribute("aria-pressed")).toBe("true");
    await user.click(band("calories"));
    expect(band("calories").getAttribute("aria-pressed")).toBe("true");
    expect(band("protein").getAttribute("aria-pressed")).toBe("false");
    await user.click(band("calories"));
    expect(band("calories").getAttribute("aria-pressed")).toBe("false");
    expect(meters()).toHaveLength(0);
  });

  it("toggle with Enter and Space", async () => {
    const { user } = await open();
    band("fruitVeg").focus();
    await user.keyboard("{Enter}");
    expect(band("fruitVeg").getAttribute("aria-pressed")).toBe("true");
    await user.keyboard(" ");
    expect(band("fruitVeg").getAttribute("aria-pressed")).toBe("false");
  });

  it("take the whole band as the tap target", async () => {
    await open();
    const b = band("protein");
    expect(pillar("protein").contains(b)).toBe(true);
    for (const part of ["[data-figure]", ".pillar-name", "[data-bar]"]) {
      expect(b.querySelector(part), part).not.toBeNull();
    }
  });

  it("show an eye that is hidden from assistive tech: outline off, filled on", async () => {
    const { user } = await open();
    const off = eye("protein");
    expect(off?.getAttribute("aria-hidden")).toBe("true");
    expect(off?.getAttribute("data-eye")).toBe("off");
    await user.click(band("protein"));
    expect(eye("protein")?.getAttribute("data-eye")).toBe("on");
    expect(eye("protein")?.closest('[aria-hidden="true"]')).not.toBeNull();
    expect(eye("calories")?.getAttribute("data-eye")).toBe("off");
  });

  it("can't be tapped without a target, show no eye, and keep Set a target", async () => {
    await open({
      targets: createFakeTargets({ ...TARGETS, protein: null }),
    });
    expect(pillar("protein").querySelector("button")).toBeNull();
    expect(eye("protein")).toBeNull();
    expect(
      within(pillar("protein")).getByRole("link", { name: "Set a target" }),
    ).toBeTruthy();
    expect(band("calories")).toBeTruthy();
  });

  it("stay on when moving to another day, and nothing is on after a reload", async () => {
    const { user } = await open();
    await user.click(band("protein"));
    await user.click(screen.getByRole("button", { name: "Previous day" }));
    expect(band("protein").getAttribute("aria-pressed")).toBe("true");
    document.body.innerHTML = "";
    renderToday({ entries: day(CHICKEN) });
    await loaded();
    expect(band("protein").getAttribute("aria-pressed")).toBe("false");
  });

  it("can be tapped on a day with no entries, and keep their state", async () => {
    setNow(2026, 10, 30);
    renderToday();
    await loaded();
    const user = userEvent.setup();
    await user.click(band("calories"));
    expect(band("calories").getAttribute("aria-pressed")).toBe("true");
  });
});

describe("the journal meter", () => {
  it("has one calorie lane with Calories on", async () => {
    const { user } = await open();
    await user.click(band("calories"));
    const [chicken] = meters();
    expect(meters()).toHaveLength(2);
    expect(lanes(chicken as HTMLElement)).toEqual(["calories"]);
    expect(laneFill(chicken as HTMLElement, "calories")?.style.width).toBe(
      `${(231 / 2200) * 100}%`,
    );
  });

  it("has calories then protein with Protein on", async () => {
    const { user } = await open();
    await user.click(band("protein"));
    const [chicken] = meters() as [HTMLElement];
    expect(lanes(chicken)).toEqual(["calories", "protein"]);
    expect(laneFill(chicken, "protein")?.style.width).toBe(
      `${(43 / 140) * 100}%`,
    );
  });

  it("has calories then fruit & veg with Fruit & veg on, and no fill for a share of 0", async () => {
    const { user } = await open();
    await user.click(band("fruitVeg"));
    const [chicken, berries] = meters() as [HTMLElement, HTMLElement];
    expect(lanes(chicken)).toEqual(["calories", "fruitVeg"]);
    expect(laneFill(chicken, "fruitVeg")).toBeNull();
    expect(laneFill(berries, "fruitVeg")?.style.width).toBe(
      `${(85 / 800) * 100}%`,
    );
  });

  it("shows only the goal lane without a calorie limit", async () => {
    const { user } = await open({
      targets: createFakeTargets({ ...TARGETS, calories: null }),
    });
    await user.click(band("protein"));
    expect(lanes(meters()[0] as HTMLElement)).toEqual(["protein"]);
  });

  it("stops a lane's fill at the full width", async () => {
    const { user } = await open({
      entries: day(sampleItem({ kcal: 2508 })),
    });
    await user.click(band("calories"));
    const [m] = meters() as [HTMLElement];
    expect(laneFill(m, "calories")?.style.width).toBe("100%");
    expect(m.getAttribute("aria-label")).toBe("114% of calorie limit.");
  });

  it("has a text equivalent naming each lane", async () => {
    const { user } = await open();
    await user.click(band("protein"));
    const [chicken, berries] = meters() as [HTMLElement, HTMLElement];
    expect(chicken.getAttribute("role")).toBe("img");
    expect(chicken.getAttribute("aria-label")).toBe(
      "11% of calorie limit, 31% of protein goal.",
    );
    expect(berries.getAttribute("aria-label")).toBe(
      "2% of calorie limit, 1% of protein goal.",
    );
  });

  it("reads a tiny share as under 1%", async () => {
    const { user } = await open({
      entries: day(sampleItem({ kcal: 2, protein: 0 })),
    });
    await user.click(band("protein"));
    expect(meters()[0]?.getAttribute("aria-label")).toBe(
      "under 1% of calorie limit, 0% of protein goal.",
    );
  });

  it("goes away when the band is turned off, leaving the rows plain", async () => {
    const { user } = await open();
    await user.click(band("calories"));
    await user.click(band("calories"));
    expect(meters()).toHaveLength(0);
  });

  it("leaves a row's Delete and Log now working with a meter showing", async () => {
    const { user } = await open();
    await user.click(band("calories"));
    const row = document.querySelector("[data-row]") as HTMLElement;
    await user.click(row);
    expect(screen.getByRole("button", { name: /^Delete / })).toBeTruthy();
    expect(screen.getByRole("button", { name: /^Log .* now$/ })).toBeTruthy();
    expect(meters()).toHaveLength(2);
  });

  it("leaves the day's totals and the bands' bars unchanged", async () => {
    const { user } = await open();
    const before = pillar("calories").querySelector("[data-fill]")?.outerHTML;
    const figureBefore =
      pillar("calories").querySelector("[data-figure]")?.textContent;
    await user.click(band("calories"));
    expect(pillar("calories").querySelector("[data-fill]")?.outerHTML).toBe(
      before,
    );
    expect(pillar("calories").querySelector("[data-figure]")?.textContent).toBe(
      figureBefore,
    );
  });
});

describe("line 2 of a row with Fruit & veg on", () => {
  const detail = (n: number) =>
    document.querySelectorAll("[data-item-detail]")[n]?.textContent;

  it("reads '<grams> g, all fruit & veg' for a counted item, keeping est. portion, dropping protein", async () => {
    const { user } = await open();
    await user.click(band("fruitVeg"));
    expect(detail(1)).toBe("85 g est. portion, all fruit & veg");
    expect(detail(1)).not.toContain("protein");
  });

  it("shows only the grams for an item that doesn't count", async () => {
    const { user } = await open();
    await user.click(band("fruitVeg"));
    expect(detail(0)).toBe("150 g");
  });

  it("is unchanged with Calories or Protein on", async () => {
    const { user } = await open();
    await user.click(band("calories"));
    expect(detail(0)).toBe("150 g, 43.0 g protein");
    await user.click(band("protein"));
    expect(detail(0)).toBe("150 g, 43.0 g protein");
  });
});

describe("the caption under Food journal", () => {
  it("invites a tap with nothing on, then follows the band that's on", async () => {
    const { user } = await open();
    expect(caption()?.textContent).toBe(
      "Tap a band above to see which foods filled it, and what they cost.",
    );
    await user.click(band("calories"));
    expect(caption()?.textContent).toBe(
      "Each food's share of your 2,200 kcal limit. A full bar is the whole day.",
    );
    await user.click(band("protein"));
    expect(caption()?.textContent).toBe(
      "Each food's share of your day: calories on top, protein below. A full bar is the whole day.",
    );
  });

  it("is announced politely", async () => {
    await open();
    expect(caption()?.getAttribute("aria-live")).toBe("polite");
  });

  it("is hidden on a day with no entries", async () => {
    setNow(2026, 10, 30);
    renderToday();
    await loaded();
    expect(caption()).toBeNull();
  });

  it("is hidden when no band can be tapped", async () => {
    await open({
      targets: createFakeTargets({
        calories: null,
        protein: null,
        fruitVeg: null,
        fruitVegEdited: false,
      }),
    });
    expect(caption()).toBeNull();
  });
});
