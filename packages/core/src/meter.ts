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

export function shareOf(_amount: number, _target: number): number {
  throw new Error("not implemented");
}

export function laneFill(_share: number): number {
  throw new Error("not implemented");
}

export function formatShare(_share: number): string {
  throw new Error("not implemented");
}

export function meterLanes(
  _selected: PillarKind,
  _item: Totals,
  _targets: ResolvedTargets,
): MeterLane[] {
  throw new Error("not implemented");
}

export function meterLabel(_lanes: readonly MeterLane[]): string {
  throw new Error("not implemented");
}

export function bandCaption(
  _selected: PillarKind | null,
  _targets: ResolvedTargets,
): string {
  throw new Error("not implemented");
}
