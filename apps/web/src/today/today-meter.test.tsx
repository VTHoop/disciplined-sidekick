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

type Kind = "calories" | "protein" | "fruitVeg";
const band = (kind: Exclude<Kind, "calories">) =>
  pillar(kind).querySelector("button") as HTMLButtonElement;
const glyph = (kind: Kind) => pillar(kind).querySelector("[data-glyph]");
const meters = () => [
  ...document.querySelectorAll<HTMLElement>("[data-meter]"),
];
const rowOf = (m: HTMLElement) => m.closest("[data-meter-row]") as HTMLElement;
const fill = (m: HTMLElement, side: "left" | "right") =>
  m.querySelector<HTMLElement>(`[data-half="${side}"] [data-fill]`);
/** A fill's width as a percent of its half. */
const width = (m: HTMLElement, side: "left" | "right") =>
  Number.parseFloat(fill(m, side)?.style.width ?? "NaN");
const printed = (m: HTMLElement) =>
  rowOf(m).querySelector("[data-ratio]")?.textContent;
const caption = () => document.querySelector("[data-caption]");

async function open(opts: Parameters<typeof renderToday>[0] = {}) {
  setNow(2026, 10, 30);
  const view = renderToday({ entries: day(CHICKEN, BERRIES), ...opts });
  await loaded();
  return { ...view, user: userEvent.setup() };
}

// With the test targets (2,200 kcal, 140 g protein, 800 g fruit & veg):
const CHICKEN_PROTEIN = 43 / 140 / (231 / 2200); // 2.9×
const BERRIES_PROTEIN = 1 / 140 / (50 / 2200); // 0.3×
const BERRIES_PRODUCE = 85 / 800 / (50 / 2200); // 4.7×

describe("band toggles", () => {
  it("are buttons for Protein and Fruit & veg, announced as not pressed, with nothing on when Today opens", async () => {
    await open();
    for (const kind of ["protein", "fruitVeg"] as const) {
      expect(band(kind).getAttribute("aria-pressed")).toBe("false");
    }
    expect(meters()).toHaveLength(0);
  });

  it("leave the Calories band as plain content: not a button, no focus, nothing happens when tapped", async () => {
    const { user } = await open();
    const calories = pillar("calories");
    expect(calories.querySelector("button")).toBeNull();
    expect(calories.querySelector("[tabindex]")).toBeNull();
    expect(calories.querySelector("[aria-pressed]")).toBeNull();
    await user.click(calories);
    await user.click(within(calories).getByText("Calories"));
    expect(document.querySelectorAll("[aria-pressed=true]")).toHaveLength(0);
    expect(meters()).toHaveLength(0);
  });

  it("turn one band on at a time, and the band that's on off again", async () => {
    const { user } = await open();
    await user.click(band("protein"));
    expect(band("protein").getAttribute("aria-pressed")).toBe("true");
    await user.click(band("fruitVeg"));
    expect(band("fruitVeg").getAttribute("aria-pressed")).toBe("true");
    expect(band("protein").getAttribute("aria-pressed")).toBe("false");
    await user.click(band("fruitVeg"));
    expect(band("fruitVeg").getAttribute("aria-pressed")).toBe("false");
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

  it("show a bars glyph, hidden from assistive tech: outline off, filled on, and not a chevron", async () => {
    const { user } = await open();
    const off = glyph("protein");
    expect(off?.getAttribute("aria-hidden")).toBe("true");
    expect(off?.getAttribute("data-glyph")).toBe("off");
    expect(off?.querySelectorAll("svg line")).toHaveLength(3);
    expect(off?.querySelector("svg polyline, svg path")).toBeNull();
    await user.click(band("protein"));
    expect(glyph("protein")?.getAttribute("data-glyph")).toBe("on");
    expect(glyph("protein")?.closest('[aria-hidden="true"]')).not.toBeNull();
    expect(glyph("fruitVeg")?.getAttribute("data-glyph")).toBe("off");
  });

  it("show no glyph on the Calories band", async () => {
    await open();
    expect(glyph("calories")).toBeNull();
  });

  it("can't be tapped without a target, show no glyph, and keep Set a target", async () => {
    await open({
      targets: createFakeTargets({ ...TARGETS, protein: null }),
    });
    expect(pillar("protein").querySelector("button")).toBeNull();
    expect(glyph("protein")).toBeNull();
    expect(
      within(pillar("protein")).getByRole("link", { name: "Set a target" }),
    ).toBeTruthy();
    expect(band("fruitVeg")).toBeTruthy();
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
    await user.click(band("fruitVeg"));
    expect(band("fruitVeg").getAttribute("aria-pressed")).toBe("true");
  });
});

describe("the journal bar", () => {
  it("is one bar per row, centred on a line, in place of the two lanes", async () => {
    const { user } = await open();
    await user.click(band("protein"));
    expect(meters()).toHaveLength(2);
    for (const m of meters()) {
      expect(m.querySelectorAll("[data-centre]")).toHaveLength(1);
      expect(m.querySelectorAll('[data-half="left"]')).toHaveLength(1);
      expect(m.querySelectorAll('[data-half="right"]')).toHaveLength(1);
    }
  });

  it("leaves the 1× line unlabelled and hidden from the bar's text", async () => {
    const { user } = await open();
    await user.click(band("protein"));
    const [chicken] = meters() as [HTMLElement];
    expect(chicken.querySelector("[data-centre]")?.textContent).toBe("");
    expect(chicken.textContent).toBe("");
  });

  it("fills the right half in protein, linear to 3×, for a food ahead of its calories", async () => {
    const { user } = await open();
    await user.click(band("protein"));
    const [chicken] = meters() as [HTMLElement];
    expect(fill(chicken, "left")).toBeNull();
    expect(width(chicken, "right")).toBeCloseTo(
      ((CHICKEN_PROTEIN - 1) / 2) * 100,
      6,
    );
    expect(printed(chicken)).toBe("2.9×");
  });

  it("fills the left half, linear from 1× to 0×, for a food behind its calories", async () => {
    const { user } = await open();
    await user.click(band("protein"));
    const [, berries] = meters() as [HTMLElement, HTMLElement];
    expect(fill(berries, "right")).toBeNull();
    expect(width(berries, "left")).toBeCloseTo((1 - BERRIES_PROTEIN) * 100, 6);
    expect(printed(berries)).toBe("0.3×");
  });

  it("uses the produce fill to 12× with Fruit & veg on", async () => {
    const { user } = await open();
    await user.click(band("fruitVeg"));
    const [, berries] = meters() as [HTMLElement, HTMLElement];
    expect(width(berries, "right")).toBeCloseTo(
      ((BERRIES_PRODUCE - 1) / 11) * 100,
      6,
    );
    expect(printed(berries)).toBe("4.7×");
    expect(fill(berries, "right")?.getAttribute("data-fill")).toBe("fruitVeg");
  });

  it("fills the right half with the protein fill and the left with the calorie fill", async () => {
    const { user } = await open();
    await user.click(band("protein"));
    const [chicken, berries] = meters() as [HTMLElement, HTMLElement];
    expect(fill(chicken, "right")?.getAttribute("data-fill")).toBe("protein");
    expect(fill(berries, "left")?.getAttribute("data-fill")).toBe("calories");
  });

  it("fills the left half and prints 0× for a food with none of the goal", async () => {
    const { user } = await open();
    await user.click(band("fruitVeg"));
    const [chicken] = meters() as [HTMLElement];
    expect(width(chicken, "left")).toBe(100);
    expect(fill(chicken, "right")).toBeNull();
    expect(printed(chicken)).toBe("0×");
    expect(chicken.getAttribute("aria-label")).toBe("No fruit & veg.");
  });

  it("stops at a full right half past the cap, and prints the true value", async () => {
    const { user } = await open({
      entries: day(sampleItem({ kcal: 20, protein: 20, fruitVegG: 0 })),
    });
    await user.click(band("protein"));
    const [m] = meters() as [HTMLElement];
    expect(width(m, "right")).toBe(100);
    expect(printed(m)).toBe("16×");
  });

  it("shows an empty well and no number for a food with 0 kcal", async () => {
    const { user } = await open({
      entries: day(
        sampleItem({ name: "water", kcal: 0, protein: 0, fruitVegG: 0 }),
      ),
    });
    await user.click(band("protein"));
    const [water] = meters() as [HTMLElement];
    expect(fill(water, "left")).toBeNull();
    expect(fill(water, "right")).toBeNull();
    expect(rowOf(water).querySelector("[data-ratio]")).toBeNull();
    expect(water.getAttribute("aria-label")).toBe("No calories.");
  });

  it("keeps an empty, hidden slot for the ratio on a 0 kcal row, so its 1× line sits where every other row's does", async () => {
    const { user } = await open({
      entries: day(
        CHICKEN,
        sampleItem({
          position: 1,
          name: "water",
          kcal: 0,
          protein: 0,
          fruitVegG: 0,
        }),
      ),
    });
    await user.click(band("protein"));
    const [chicken, water] = meters() as [HTMLElement, HTMLElement];
    const slot = rowOf(water).querySelector(".meter-ratio");
    expect(slot).not.toBeNull();
    expect(slot?.textContent).toBe("");
    expect(slot?.getAttribute("aria-hidden")).toBe("true");
    expect(rowOf(chicken).querySelectorAll(".meter-ratio")).toHaveLength(1);
  });

  it("reads the same for the same food at any portion, and whatever else was eaten", async () => {
    const { user } = await open({
      entries: day(
        CHICKEN,
        sampleItem({ ...CHICKEN, position: 1, kcal: 462, protein: 86 }),
        sampleItem({ ...CHICKEN, position: 2, kcal: 23.1, protein: 4.3 }),
      ),
    });
    await user.click(band("protein"));
    expect(meters().map(printed)).toEqual(["2.9×", "2.9×", "2.9×"]);
  });

  it("uses 2,000 kcal in place of a calorie limit that isn't set", async () => {
    const { user } = await open({
      targets: createFakeTargets({ ...TARGETS, calories: null }),
    });
    await user.click(band("protein"));
    const [chicken] = meters() as [HTMLElement];
    expect(printed(chicken)).toBe("2.7×");
  });

  it("prints the ratio after the well, at the row's right end, hidden from assistive tech", async () => {
    const { user } = await open();
    await user.click(band("protein"));
    const [chicken] = meters() as [HTMLElement];
    const ratio = rowOf(chicken).querySelector("[data-ratio]") as HTMLElement;
    expect(chicken.compareDocumentPosition(ratio)).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    );
    expect(ratio.closest('[aria-hidden="true"]')).not.toBeNull();
    expect(chicken.contains(ratio)).toBe(false);
  });

  it("has a text equivalent using the printed number without the ×", async () => {
    const { user } = await open();
    await user.click(band("protein"));
    const [chicken, berries] = meters() as [HTMLElement, HTMLElement];
    expect(chicken.getAttribute("role")).toBe("img");
    expect(chicken.getAttribute("aria-label")).toBe(
      "2.9 times the protein per calorie your goal needs.",
    );
    expect(berries.getAttribute("aria-label")).toBe(
      "0.3 times the protein per calorie your goal needs.",
    );
    await user.click(band("fruitVeg"));
    expect(meters()[1]?.getAttribute("aria-label")).toBe(
      "4.7 times the fruit & veg per calorie your goal needs.",
    );
  });

  it("keeps rows in time order with nothing filtered or hidden", async () => {
    const { user } = await open();
    const names = () =>
      [...document.querySelectorAll("[data-item-name]")].map(
        (n) => n.textContent,
      );
    const before = names();
    await user.click(band("protein"));
    expect(names()).toEqual(before);
    expect(document.querySelectorAll("[data-item]")).toHaveLength(2);
  });

  it("goes away when the band is turned off, leaving the rows plain", async () => {
    const { user } = await open();
    await user.click(band("protein"));
    await user.click(band("protein"));
    expect(meters()).toHaveLength(0);
    expect(document.querySelector("[data-ratio]")).toBeNull();
  });

  it("leaves a row's Delete and Log now working with a bar showing", async () => {
    const { user } = await open();
    await user.click(band("protein"));
    const row = document.querySelector("[data-row]") as HTMLElement;
    await user.click(row);
    expect(screen.getByRole("button", { name: /^Delete / })).toBeTruthy();
    expect(screen.getByRole("button", { name: /^Log .* now$/ })).toBeTruthy();
    expect(meters()).toHaveLength(2);
  });

  it("leaves the day's totals and the bands' bars unchanged", async () => {
    const { user } = await open();
    const before = pillar("protein").querySelector("[data-fill]")?.outerHTML;
    const figureBefore =
      pillar("protein").querySelector("[data-figure]")?.textContent;
    await user.click(band("protein"));
    expect(pillar("protein").querySelector("[data-fill]")?.outerHTML).toBe(
      before,
    );
    expect(pillar("protein").querySelector("[data-figure]")?.textContent).toBe(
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

  it("is unchanged with Protein on", async () => {
    const { user } = await open();
    await user.click(band("protein"));
    expect(detail(0)).toBe("150 g, 43.0 g protein");
  });
});

describe("the caption under Food journal", () => {
  it("invites a tap with nothing on, then follows the band that's on", async () => {
    const { user } = await open();
    expect(caption()?.textContent).toBe(
      "Tap Protein or Fruit & veg above to see how much each food gives per calorie.",
    );
    await user.click(band("protein"));
    expect(caption()?.textContent).toBe(
      "Protein per calorie. 1× keeps pace with 140 g in 2,200 kcal; right of it is ahead.",
    );
    await user.click(band("fruitVeg"));
    expect(caption()?.textContent).toBe(
      "Fruit & veg per calorie. 1× keeps pace with 800 g in 2,200 kcal; right of it is ahead.",
    );
  });

  it("says a 2,000 kcal day is used when no calorie limit is set", async () => {
    const { user } = await open({
      targets: createFakeTargets({ ...TARGETS, calories: null }),
    });
    await user.click(band("protein"));
    expect(caption()?.textContent).toBe(
      "Protein per calorie. 1× keeps pace with 140 g in a 2,000 kcal day, since no calorie limit is set.",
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
        fruitVegEdited: true,
      }),
    });
    expect(caption()).toBeNull();
  });

  it("is hidden when only the Calories target is set, since no band can be tapped", async () => {
    await open({
      targets: createFakeTargets({
        calories: 2200,
        protein: null,
        fruitVeg: null,
        fruitVegEdited: true,
      }),
    });
    expect(caption()).toBeNull();
  });
});
