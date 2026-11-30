import type { Totals } from "./nutrition.js";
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

const grouped = (n: number) => n.toLocaleString("en-US");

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
    return `Each food's share of your ${grouped(targets.calories ?? 0)} kcal limit. ${FULL_BAR}`;
  }
  const word = selected === "protein" ? "protein" : "fruit & veg";
  if (targets.calories === null) {
    return `Each food's share of your ${grouped(targets[selected] ?? 0)} g ${word} goal. ${FULL_BAR}`;
  }
  return `Each food's share of your day: calories on top, ${word} below. ${FULL_BAR}`;
}
