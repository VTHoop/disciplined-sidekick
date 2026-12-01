import { describe, expect, it } from "vitest";
import { bandCaption, formatRatio, perCalorieRatio, ratioBar } from "./meter";

const TARGETS = { calories: 2200, protein: 160, fruitVeg: 800 };
const NO_LIMIT = { ...TARGETS, calories: null };
const CHICKEN = { kcal: 231, protein: 43, fruitVegG: 0 };
const BACON = { kcal: 160, protein: 10, fruitVegG: 0 };
const BERRIES = { kcal: 50, protein: 1, fruitVegG: 85 };

describe("perCalorieRatio", () => {
  it("divides the share of the goal by the share of the calorie limit", () => {
    expect(perCalorieRatio("protein", CHICKEN, TARGETS)).toBeCloseTo(
      43 / 160 / (231 / 2200),
      10,
    );
    expect(perCalorieRatio("protein", BACON, TARGETS)).toBeCloseTo(
      10 / 160 / (160 / 2200),
      10,
    );
    expect(perCalorieRatio("fruitVeg", BERRIES, TARGETS)).toBeCloseTo(
      85 / 800 / (50 / 2200),
      10,
    );
  });

  it("reads 2.6× for chicken breast and 0.9× for four slices of bacon", () => {
    expect(formatRatio(perCalorieRatio("protein", CHICKEN, TARGETS))).toBe(
      "2.6×",
    );
    expect(formatRatio(perCalorieRatio("protein", BACON, TARGETS))).toBe(
      "0.9×",
    );
  });

  it("is the same for any portion of the same food", () => {
    const double = { kcal: 462, protein: 86, fruitVegG: 0 };
    const tiny = { kcal: 23.1, protein: 4.3, fruitVegG: 0 };
    const base = perCalorieRatio("protein", CHICKEN, TARGETS) as number;
    expect(perCalorieRatio("protein", double, TARGETS)).toBeCloseTo(base, 10);
    expect(perCalorieRatio("protein", tiny, TARGETS)).toBeCloseTo(base, 10);
  });

  it("uses 2,000 kcal in place of a calorie limit that isn't set", () => {
    expect(perCalorieRatio("protein", CHICKEN, NO_LIMIT)).toBeCloseTo(
      43 / 160 / (231 / 2000),
      10,
    );
  });

  it("is 0 for a food with none of the goal", () => {
    expect(perCalorieRatio("fruitVeg", CHICKEN, TARGETS)).toBe(0);
  });

  it("is null for a food with 0 kcal, whatever it gives of the goal", () => {
    expect(
      perCalorieRatio(
        "protein",
        { kcal: 0, protein: 5, fruitVegG: 0 },
        TARGETS,
      ),
    ).toBeNull();
  });

  it("is null when the goal isn't set", () => {
    expect(
      perCalorieRatio("protein", CHICKEN, { ...TARGETS, protein: null }),
    ).toBeNull();
  });
});

describe("formatRatio", () => {
  it("prints one decimal under 10×", () => {
    expect(formatRatio(2.4)).toBe("2.4×");
    expect(formatRatio(0.3)).toBe("0.3×");
    expect(formatRatio(1)).toBe("1.0×");
    expect(formatRatio(9.94)).toBe("9.9×");
  });

  it("prints a whole number from 10×, choosing the format after rounding", () => {
    expect(formatRatio(10)).toBe("10×");
    expect(formatRatio(12)).toBe("12×");
    expect(formatRatio(18.4)).toBe("18×");
    expect(formatRatio(9.96)).toBe("10×");
  });

  it("prints 0× for none of the goal", () => {
    expect(formatRatio(0)).toBe("0×");
  });

  it("prints 'under 0.1×' for a ratio above 0 that rounds to 0.0", () => {
    expect(formatRatio(0.04)).toBe("under 0.1×");
    expect(formatRatio(0.001)).toBe("under 0.1×");
    expect(formatRatio(0.06)).toBe("0.1×");
  });

  it("rounds before choosing the format at both edges", () => {
    expect(formatRatio(9.95)).toBe("10×");
    expect(formatRatio(0.05)).toBe("0.1×");
    expect(formatRatio(0.049)).toBe("under 0.1×");
  });

  it("prints nothing for no ratio", () => {
    expect(formatRatio(null)).toBe("");
  });
});

describe("ratioBar fills", () => {
  const withRatio = (ratio: number, kcal = 100) => ({
    // Protein share ÷ calorie share = ratio: 160 g goal, 2,200 kcal limit.
    kcal,
    protein: (ratio * 160 * kcal) / 2200,
    fruitVegG: (ratio * 800 * kcal) / 2200,
  });

  it("starts empty at 0× and fills linearly to the cap at the right edge: 3× for protein", () => {
    expect(ratioBar("protein", withRatio(0), TARGETS).fill).toBe(0);
    expect(ratioBar("protein", withRatio(1.5), TARGETS).fill).toBeCloseTo(
      0.5,
      10,
    );
    expect(ratioBar("protein", withRatio(2), TARGETS).fill).toBeCloseTo(
      2 / 3,
      10,
    );
    expect(ratioBar("protein", withRatio(3), TARGETS).fill).toBeCloseTo(1, 10);
  });

  it("fills linearly to 12× for fruit & veg", () => {
    expect(ratioBar("fruitVeg", withRatio(6), TARGETS).fill).toBeCloseTo(
      0.5,
      10,
    );
    expect(ratioBar("fruitVeg", withRatio(12), TARGETS).fill).toBeCloseTo(
      1,
      10,
    );
  });

  it("marks 1× with a tick a third of the way along for protein and a twelfth for fruit & veg", () => {
    expect(ratioBar("protein", CHICKEN, TARGETS).tick).toBeCloseTo(1 / 3, 10);
    expect(ratioBar("fruitVeg", CHICKEN, TARGETS).tick).toBeCloseTo(1 / 12, 10);
  });

  it("fills exactly up to the tick at 1×", () => {
    const protein = ratioBar("protein", withRatio(1), TARGETS);
    expect(protein.fill).toBeCloseTo(protein.tick, 10);
    const produce = ratioBar("fruitVeg", withRatio(1), TARGETS);
    expect(produce.fill).toBeCloseTo(produce.tick, 10);
  });

  it("shows an empty well for a food with none of the goal, and prints 0×", () => {
    const bar = ratioBar("fruitVeg", CHICKEN, TARGETS);
    expect(bar.fill).toBe(0);
    expect(bar.text).toBe("0×");
  });

  it("fills the whole bar past the cap, and prints the true value", () => {
    const protein = ratioBar("protein", withRatio(5), TARGETS);
    expect(protein.fill).toBe(1);
    expect(protein.text).toBe("5.0×");
    const produce = ratioBar("fruitVeg", withRatio(18), TARGETS);
    expect(produce.fill).toBe(1);
    expect(produce.text).toBe("18×");
  });

  it("shows an empty well and no number for 0 kcal", () => {
    const bar = ratioBar(
      "protein",
      { kcal: 0, protein: 5, fruitVegG: 0 },
      TARGETS,
    );
    expect(bar).toMatchObject({ fill: 0, text: "" });
  });

  it("shows an empty well and no number when the goal isn't set", () => {
    const bar = ratioBar("protein", CHICKEN, { ...TARGETS, protein: null });
    expect(bar).toEqual({ fill: 0, tick: 1 / 3, text: "", label: "" });
  });
});

describe("ratioBar label", () => {
  it("says how many times the protein per calorie the goal needs", () => {
    expect(ratioBar("protein", CHICKEN, TARGETS).label).toBe(
      "2.6 times the protein per calorie your goal needs.",
    );
  });

  it("names fruit & veg, and uses a whole number from 10×", () => {
    expect(
      ratioBar("fruitVeg", { kcal: 10, protein: 0, fruitVegG: 43.64 }, TARGETS)
        .label,
    ).toBe("12 times the fruit & veg per calorie your goal needs.");
  });

  it("says 'No protein.' or 'No fruit & veg.' for none of the goal", () => {
    expect(ratioBar("protein", { ...CHICKEN, protein: 0 }, TARGETS).label).toBe(
      "No protein.",
    );
    expect(ratioBar("fruitVeg", CHICKEN, TARGETS).label).toBe(
      "No fruit & veg.",
    );
  });

  it("says 'No calories.' for 0 kcal, before anything else", () => {
    expect(
      ratioBar("protein", { kcal: 0, protein: 0, fruitVegG: 0 }, TARGETS).label,
    ).toBe("No calories.");
  });

  it("reads a tiny ratio as under 0.1", () => {
    expect(
      ratioBar("protein", { kcal: 2000, protein: 1, fruitVegG: 0 }, TARGETS)
        .label,
    ).toBe("under 0.1 times the protein per calorie your goal needs.");
  });
});

describe("bandCaption", () => {
  it("invites a tap with nothing on", () => {
    expect(bandCaption(null, TARGETS)).toBe(
      "Tap Protein or Fruit & veg above to see how much each food gives per calorie.",
    );
  });

  it("explains Protein and Fruit & veg with the user's own targets", () => {
    expect(bandCaption("protein", TARGETS)).toBe(
      "Protein per calorie. 1× keeps pace with 160 g in 2,200 kcal; right of it is ahead.",
    );
    expect(bandCaption("fruitVeg", TARGETS)).toBe(
      "Fruit & veg per calorie. 1× keeps pace with 800 g in 2,200 kcal; right of it is ahead.",
    );
  });

  it("groups the goal like the limit", () => {
    expect(bandCaption("fruitVeg", { ...TARGETS, fruitVeg: 1200 })).toBe(
      "Fruit & veg per calorie. 1× keeps pace with 1,200 g in 2,200 kcal; right of it is ahead.",
    );
  });

  it("says a 2,000 kcal day is used when no calorie limit is set", () => {
    expect(bandCaption("protein", NO_LIMIT)).toBe(
      "Protein per calorie. 1× keeps pace with 160 g in a 2,000 kcal day, since no calorie limit is set.",
    );
    expect(bandCaption("fruitVeg", NO_LIMIT)).toBe(
      "Fruit & veg per calorie. 1× keeps pace with 800 g in a 2,000 kcal day, since no calorie limit is set.",
    );
  });
});
