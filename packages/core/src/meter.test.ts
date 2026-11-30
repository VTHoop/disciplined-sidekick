import { describe, expect, it } from "vitest";
import {
  bandCaption,
  formatShare,
  laneFill,
  meterLabel,
  meterLanes,
  shareOf,
} from "./meter";

const TARGETS = { calories: 2200, protein: 160, fruitVeg: 800 };
const CHICKEN = { kcal: 231, protein: 43, fruitVegG: 0 };

describe("shareOf and laneFill", () => {
  it("divides the amount by the target", () => {
    expect(shareOf(231, 2200)).toBeCloseTo(0.105, 10);
  });

  it("stops the fill at the full lane and floors it at 0", () => {
    expect(laneFill(2.5)).toBe(1);
    expect(laneFill(0.4)).toBe(0.4);
    expect(laneFill(0)).toBe(0);
    expect(laneFill(-1)).toBe(0);
  });
});

describe("formatShare", () => {
  it("rounds to a whole percent, even above 100%", () => {
    expect(formatShare(0.1049)).toBe("10%");
    expect(formatShare(0.27)).toBe("27%");
    expect(formatShare(1.14)).toBe("114%");
  });

  it("reads a share above 0 but under 0.5% as under 1%", () => {
    expect(formatShare(0.001)).toBe("under 1%");
    expect(formatShare(0.0049)).toBe("under 1%");
    expect(formatShare(0.005)).toBe("1%");
  });

  it("reads a share of 0 as 0%", () => {
    expect(formatShare(0)).toBe("0%");
  });
});

describe("meterLanes", () => {
  it("has one calorie lane with Calories on", () => {
    const lanes = meterLanes("calories", CHICKEN, TARGETS);
    expect(lanes.map((l) => l.pillar)).toEqual(["calories"]);
    expect(lanes[0]?.share).toBeCloseTo(231 / 2200, 10);
  });

  it("has calories then protein with Protein on", () => {
    const lanes = meterLanes("protein", CHICKEN, TARGETS);
    expect(lanes.map((l) => l.pillar)).toEqual(["calories", "protein"]);
    expect(lanes[1]?.share).toBeCloseTo(43 / 160, 10);
  });

  it("has calories then fruit & veg with Fruit & veg on", () => {
    const lanes = meterLanes(
      "fruitVeg",
      { ...CHICKEN, fruitVegG: 80 },
      TARGETS,
    );
    expect(lanes.map((l) => l.pillar)).toEqual(["calories", "fruitVeg"]);
    expect(lanes[1]?.share).toBeCloseTo(0.1, 10);
  });

  it("keeps only the goal lane without a calorie limit", () => {
    const lanes = meterLanes("protein", CHICKEN, {
      ...TARGETS,
      calories: null,
    });
    expect(lanes.map((l) => l.pillar)).toEqual(["protein"]);
  });

  it("clamps a lane's fill but keeps its true share", () => {
    const [lane] = meterLanes("calories", { ...CHICKEN, kcal: 2508 }, TARGETS);
    expect(lane?.fill).toBe(1);
    expect(lane?.share).toBeCloseTo(1.14, 10);
  });
});

describe("meterLabel", () => {
  it("names both lanes", () => {
    expect(meterLabel(meterLanes("protein", CHICKEN, TARGETS))).toBe(
      "11% of calorie limit, 27% of protein goal.",
    );
  });

  it("names only the goal without a calorie limit", () => {
    expect(
      meterLabel(
        meterLanes("protein", CHICKEN, { ...TARGETS, calories: null }),
      ),
    ).toBe("27% of protein goal.");
  });

  it("names the fruit & veg goal and keeps shares above 100%", () => {
    expect(
      meterLabel(
        meterLanes(
          "fruitVeg",
          { kcal: 2508, protein: 0, fruitVegG: 0 },
          TARGETS,
        ),
      ),
    ).toBe("114% of calorie limit, 0% of fruit & veg goal.");
  });
});

describe("bandCaption", () => {
  it("invites a tap with nothing on", () => {
    expect(bandCaption(null, TARGETS)).toBe(
      "Tap a band above to see which foods filled it, and what they cost.",
    );
  });

  it("explains Calories with a grouped limit", () => {
    expect(bandCaption("calories", TARGETS)).toBe(
      "Each food's share of your 2,200 kcal limit. A full bar is the whole day.",
    );
  });

  it("explains Protein and Fruit & veg", () => {
    expect(bandCaption("protein", TARGETS)).toBe(
      "Each food's share of your day: calories on top, protein below. A full bar is the whole day.",
    );
    expect(bandCaption("fruitVeg", TARGETS)).toBe(
      "Each food's share of your day: calories on top, fruit & veg below. A full bar is the whole day.",
    );
  });

  it("names the goal when there is no calorie limit", () => {
    const targets = { ...TARGETS, calories: null, fruitVeg: 1200 };
    expect(bandCaption("protein", targets)).toBe(
      "Each food's share of your 160 g protein goal. A full bar is the whole day.",
    );
    expect(bandCaption("fruitVeg", targets)).toBe(
      "Each food's share of your 1,200 g fruit & veg goal. A full bar is the whole day.",
    );
  });
});
