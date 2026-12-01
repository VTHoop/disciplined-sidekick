import { formatKcalGrouped, type Totals } from "./nutrition.js";
import type { ResolvedTargets } from "./targets.js";

/** The bands whose rows show a per-calorie ratio. */
export type RatioBand = "protein" | "fruitVeg";

/** The calorie limit the ratio uses when none is set. */
export const DEFAULT_CALORIE_LIMIT = 2000;

/** The ratio at which the right half is full: 3× for protein, 12× for fruit & veg. */
export const RATIO_CAP: Record<RatioBand, number> = {
  protein: 3,
  fruitVeg: 12,
};

/** A row's per-calorie bar for the band that's on. */
export interface RatioBar {
  /** How much of the whole bar is filled, 0 (empty, 0×) to 1 (the cap). */
  fill: number;
  /** Where the 1× tick sits along the bar, 0 to 1. */
  tick: number;
  /** How much of the left half is filled, 0 to 1. */
  left: number;
  /** How much of the right half is filled, 0 to 1. */
  right: number;
  /** The printed ratio, e.g. "2.4×"; empty for a food with 0 kcal. */
  text: string;
  /** The bar in words for assistive tech. */
  label: string;
}

const WORD: Record<RatioBand, string> = {
  protein: "protein",
  fruitVeg: "fruit & veg",
};

const clamp01 = (n: number) => Math.min(Math.max(n, 0), 1);

/**
 * The food's share of the goal ÷ its share of the calorie limit (2,000 kcal
 * when none is set). It depends only on the food and the targets, so any
 * portion of a food reads the same. Null for 0 kcal, or when the goal isn't set.
 */
export function perCalorieRatio(
  band: RatioBand,
  item: Totals,
  targets: ResolvedTargets,
): number | null {
  const goal = targets[band];
  if (goal === null || goal <= 0 || item.kcal <= 0) return null;
  const amount = band === "protein" ? item.protein : item.fruitVegG;
  const limit = targets.calories ?? DEFAULT_CALORIE_LIMIT;
  return amount / goal / (item.kcal / limit);
}

/** The printed ratio: "2.4×", "12×", "0×", "under 0.1×"; empty for null. */
export function formatRatio(ratio: number | null): string {
  if (ratio === null) return "";
  if (ratio === 0) return "0×";
  const tenths = Math.round(ratio * 10) / 10;
  if (tenths === 0) return "under 0.1×";
  // The format follows the rounded value, so 9.96 prints "10×", not "10.0×".
  if (tenths >= 10) return `${Math.round(ratio)}×`;
  return `${tenths.toFixed(1)}×`;
}

/** The row's bar: fills, printed ratio and text equivalent. */
export function ratioBar(
  band: RatioBand,
  item: Totals,
  targets: ResolvedTargets,
): RatioBar {
  const ratio = perCalorieRatio(band, item, targets);
  const text = formatRatio(ratio);
  const word = WORD[band];
  const label =
    item.kcal <= 0
      ? "No calories."
      : ratio === null
        ? ""
        : ratio === 0
          ? `No ${word}.`
          : `${text.replace("×", "")} times the ${word} per calorie your goal needs.`;
  return {
    fill: 0,
    tick: 0,
    left: ratio === null ? 0 : clamp01(1 - ratio),
    right: ratio === null ? 0 : clamp01((ratio - 1) / (RATIO_CAP[band] - 1)),
    text,
    label,
  };
}

/** The one-line caption for the journal under the band that's on. */
export function bandCaption(
  selected: RatioBand | null,
  targets: ResolvedTargets,
): string {
  if (selected === null) {
    return "Tap Protein or Fruit & veg above to see how much each food gives per calorie.";
  }
  const name = selected === "protein" ? "Protein" : "Fruit & veg";
  const goal = formatKcalGrouped(targets[selected] ?? 0);
  if (targets.calories === null) {
    return `${name} per calorie. 1× keeps pace with ${goal} g in a ${formatKcalGrouped(DEFAULT_CALORIE_LIMIT)} kcal day, since no calorie limit is set.`;
  }
  return `${name} per calorie. 1× keeps pace with ${goal} g in ${formatKcalGrouped(targets.calories)} kcal; right of it is ahead.`;
}
