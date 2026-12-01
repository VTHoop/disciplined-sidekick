import {
  formatPillarFigure,
  PILLAR_LABEL,
  type PillarKind,
  pillarSentence,
  pillarTargetLabel,
  previewPillar,
} from "@disciplined-sidekick/core";
import { Link } from "react-router";

const TRACK: Record<PillarKind, string> = {
  calories: "energy",
  protein: "protein",
  fruitVeg: "produce",
};

const percent = (fraction: number) => `${fraction * 100}%`;

interface Props {
  kind: PillarKind;
  /** The day's total so far. */
  total: number;
  target: number | null;
  /** The unsaved entry's amount, on the "just logged" sheet. */
  entry?: number;
  /** This band is the one on. */
  on?: boolean;
  /** Makes the band a toggle; Today's card only. */
  onToggle?: () => void;
}

/** A horizontal-bars glyph beside the band's name: outline when off, white on a filled circle when on. */
function BarsGlyph({ on }: { on: boolean }) {
  return (
    <span
      aria-hidden="true"
      data-glyph={on ? "on" : "off"}
      className="pillar-glyph"
    >
      <svg aria-hidden="true" viewBox="0 0 24 24" focusable="false">
        <line x1="4" y1="7" x2="20" y2="7" />
        <line x1="4" y1="12" x2="15" y2="12" />
        <line x1="4" y1="17" x2="18" y2="17" />
      </svg>
    </span>
  );
}

/** The share with its amount ("+677") apart from the rest, so a compact band can show just the amount. */
function ShareText({ text }: { text: string }) {
  const added = /^\+[\d,.]*\d/.exec(text)?.[0] ?? "";
  return (
    <>
      <span className="pillar-added">{added}</span>
      <span className="pillar-share-rest">{text.slice(added.length)}</span>
    </>
  );
}

/**
 * One pillar: a single sentence for assistive tech, and a visual (name, figure,
 * stickers, sub-label, bar) hidden from it so nothing is announced twice.
 */
export function PillarRow({ kind, total, target, entry, on, onToggle }: Props) {
  const previewing = entry !== undefined;
  const p = previewPillar(kind, total, entry ?? 0, target);
  const { after, hatch, shareText } = p;
  const solid = hatch ? hatch.from : after.fill;
  // Only Today's Protein and Fruit & veg bands with a target toggle; Calories never does, and the "just logged" card passes no onToggle.
  const toggles =
    onToggle !== undefined &&
    kind !== "calories" &&
    target !== null &&
    !previewing;
  const content = (
    <>
      <span className="sr-only">
        {pillarSentence(after, { added: previewing ? p.added : 0 })}
      </span>
      <span aria-hidden="true" className="pillar-name">
        {PILLAR_LABEL[kind]}
      </span>
      <span aria-hidden="true" data-figure className="pillar-figure num">
        {formatPillarFigure(kind, after.total)}
      </span>
      <span aria-hidden="true" className="pillar-stickers">
        {toggles && <BarsGlyph on={on === true} />}
        {after.over > 0 && (
          <span className="sticker sticker-over">
            {formatPillarFigure(kind, after.over)} over
          </span>
        )}
        {after.reached && (
          <span className="sticker sticker-reached">Reached</span>
        )}
      </span>
      {target !== null && !(previewing && hatch) && (
        <span aria-hidden="true" data-sublabel className="pillar-sublabel">
          {pillarTargetLabel(kind, target)}
        </span>
      )}
      {target === null && !previewing && (
        <Link to="/settings" className="pillar-set-target">
          Set a target
        </Link>
      )}
      {previewing && shareText && (
        <span aria-hidden="true" data-share className="pillar-share num">
          <ShareText text={shareText} />
        </span>
      )}
      <div aria-hidden="true" data-bar className="pillar-bar">
        {solid !== null && (
          <div
            data-fill
            className="pillar-fill"
            style={{ width: percent(solid) }}
          >
            <span data-level className="pillar-level" />
          </div>
        )}
        {hatch && (
          <div
            data-hatch
            className="pillar-hatch"
            style={{
              left: percent(hatch.from),
              width: percent(hatch.to - hatch.from),
            }}
          />
        )}
      </div>
    </>
  );
  return (
    <li
      data-pillar={kind}
      className={`pillar pillar-${TRACK[kind]}${toggles ? " pillar-toggle" : ""}`}
    >
      {toggles ? (
        <button
          type="button"
          className="pillar-button"
          aria-pressed={on === true}
          onClick={onToggle}
        >
          {content}
        </button>
      ) : (
        content
      )}
    </li>
  );
}
