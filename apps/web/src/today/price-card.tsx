import type {
  RatioBand,
  ResolvedTargets,
  Totals,
} from "@disciplined-sidekick/core";
import { PillarRow } from "./pillar-row";

/**
 * The three pillars. `entry` is the unsaved entry on the "just logged" sheet.
 * `selected` and `onSelect` make the Protein and Fruit & veg bands toggles (Calories is never one); only Today's card passes them.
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
  selected?: RatioBand | null;
  onSelect?: (kind: RatioBand) => void;
}) {
  const toggle = (kind: RatioBand) =>
    onSelect ? () => onSelect(kind) : undefined;
  return (
    <div data-price-card className="price-card">
      <ul className="pillars">
        <PillarRow
          kind="calories"
          total={totals.kcal}
          target={targets.calories}
          entry={entry?.kcal}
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
