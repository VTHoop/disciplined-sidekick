import type {
  PillarKind,
  ResolvedTargets,
  Totals,
} from "@disciplined-sidekick/core";
import { PillarRow } from "./pillar-row";

/**
 * The three pillars. `entry` is the unsaved entry on the "just logged" sheet.
 * `selected` and `onSelect` make the bands toggles; only Today's card passes them.
 */
export function PriceCard({
  totals,
  targets,
  entry,
  selected,
  onSelect,
}: {
  totals: Totals;
  targets: ResolvedTargets;
  entry?: Totals;
  selected?: PillarKind | null;
  onSelect?: (kind: PillarKind) => void;
}) {
  const toggle = (kind: PillarKind) =>
    onSelect ? () => onSelect(kind) : undefined;
  return (
    <div data-price-card className="price-card">
      <ul className="pillars">
        <PillarRow
          kind="calories"
          total={totals.kcal}
          target={targets.calories}
          entry={entry?.kcal}
          on={selected === "calories"}
          onToggle={toggle("calories")}
        />
        <PillarRow
          kind="protein"
          total={totals.protein}
          target={targets.protein}
          entry={entry?.protein}
          on={selected === "protein"}
          onToggle={toggle("protein")}
        />
        <PillarRow
          kind="fruitVeg"
          total={totals.fruitVegG}
          target={targets.fruitVeg}
          entry={entry?.fruitVegG}
          on={selected === "fruitVeg"}
          onToggle={toggle("fruitVeg")}
        />
      </ul>
    </div>
  );
}
