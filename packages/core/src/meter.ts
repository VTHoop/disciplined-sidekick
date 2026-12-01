import { formatKcalGrouped, type Totals } from "./nutrition.js";
import type { PillarKind } from "./pillars.js";
import type { ResolvedTargets } from "./targets.js";

export interface MeterLane {
  pillar: PillarKind;
  /** Amount ÷ target, unclamped. */
  share: number;
  /** The share stopping at the full lane, 0 to 1. */
  fill: number;
  /** What the lane measures: "calorie limit", "protein goal", "fruit & veg goal". */
  name: string;
}

const LANE_NAME: Record<PillarKind, string> = {
  calories: "calorie limit",
  protein: "protein goal",
  fruitVeg: "fruit & veg goal",
};

/** An item's share of a target: amount ÷ target. */
export function shareOf(amount: number, target: number): number {
  return amount / target;
}

/** The share as a lane fills: stopping at the full width, never below 0. */
export function laneFill(share: number): number {
  return Math.min(Math.max(share, 0), 1);
}

/** The true share as a whole percent, even above 100%; "under 1%" for 0 < share < 0.5%. */
export function formatShare(share: number): string {
  const percent = Math.round(share * 100);
  return share > 0 && percent === 0 ? "under 1%" : `${percent}%`;
}

const amountOf = (kind: PillarKind, item: Totals) =>
  kind === "calories"
    ? item.kcal
    : kind === "protein"
      ? item.protein
      : item.fruitVegG;

/**
 * The lanes of an item's meter with `selected` on: calories first, then the
 * selected goal. Without a calorie limit only the goal lane is left.
 */
export function meterLanes(
  selected: PillarKind,
  item: Totals,
  targets: ResolvedTargets,
): MeterLane[] {
  const kinds: PillarKind[] =
    selected === "calories" ? ["calories"] : ["calories", selected];
  return kinds.flatMap((pillar) => {
    const target = targets[pillar];
    if (target === null) return [];
    const share = shareOf(amountOf(pillar, item), target);
    return [{ pillar, share, fill: laneFill(share), name: LANE_NAME[pillar] }];
  });
}

/** The meter in words, e.g. "11% of calorie limit, 27% of protein goal." */
export function meterLabel(lanes: readonly MeterLane[]): string {
  return `${lanes.map((l) => `${formatShare(l.share)} of ${l.name}`).join(", ")}.`;
}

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
  /** (amount ÷ goal) ÷ (kcal ÷ calorie limit); null for a food with 0 kcal. */
  ratio: number | null;
  /** How much of the left half is filled, 0 to 1. */
  left: number;
  /** How much of the right half is filled, 0 to 1. */
  right: number;
  /** The printed ratio, e.g. "2.4×"; empty for a food with 0 kcal. */
  text: string;
  /** The bar in words for assistive tech. */
  label: string;
}

/** The food's share of the goal ÷ its share of the calorie limit; null for 0 kcal or no goal. */
export function perCalorieRatio(
  _band: RatioBand,
  _item: Totals,
  _targets: ResolvedTargets,
): number | null {
  throw new Error("not implemented");
}

/** The printed ratio: "2.4×", "12×", "0×", "under 0.1×"; empty for null. */
export function formatRatio(_ratio: number | null): string {
  throw new Error("not implemented");
}

/** The row's bar: fills, printed ratio and text equivalent. */
export function ratioBar(
  _band: RatioBand,
  _item: Totals,
  _targets: ResolvedTargets,
): RatioBar {
  throw new Error("not implemented");
}

const FULL_BAR = "A full bar is the whole day.";

/** The one-line caption for the journal under the band that's on. */
export function bandCaption(
  selected: PillarKind | null,
  targets: ResolvedTargets,
): string {
  if (selected === null) {
    return "Tap a band above to see which foods filled it, and what they cost.";
  }
  if (selected === "calories") {
    return `Each food's share of your ${formatKcalGrouped(targets.calories ?? 0)} kcal limit. ${FULL_BAR}`;
  }
  const word = selected === "protein" ? "protein" : "fruit & veg";
  if (targets.calories === null) {
    return `Each food's share of your ${formatKcalGrouped(targets[selected] ?? 0)} g ${word} goal. ${FULL_BAR}`;
  }
  return `Each food's share of your day: calories on top, ${word} below. ${FULL_BAR}`;
}
