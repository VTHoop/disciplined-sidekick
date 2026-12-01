import {
  entryTotals,
  foodLabel,
  formatGrams,
  formatKcalGrouped,
  formatProtein,
  localDate,
  type RatioBand,
  type ResolvedTargets,
  ratioBar,
} from "@disciplined-sidekick/core";
import { useEffect, useRef, useState } from "react";
import { fullDay } from "../day-label";
import type { CopyHandlers } from "../food/food-log";
import "../food/food.css";
import type { DayEntry, DayItem } from "./entries-store";

/** Identifies a saved item among the day's. */
export const itemKey = (entryId: string, position: number) =>
  `${entryId}:${position}`;

/** Entries newest first, the order the list shows them in. */
export const newestFirst = (entries: DayEntry[]) =>
  entries.toSorted((a, b) => Date.parse(b.loggedAt) - Date.parse(a.loggedAt));

const time = (loggedAt: string | Date) =>
  new Date(loggedAt).toLocaleTimeString([], { timeStyle: "short" });

const DELETE_FAILED = "Couldn't delete";

/** Log now, Delete, its confirmation and its error; mounted only while the row is open, so closing the row cancels a confirmation and clears the status line. */
function ItemPanel({
  entryId,
  item,
  label,
  online,
  logNowBlocked,
  onDelete,
  onLogNow,
}: {
  entryId: string;
  item: DayItem;
  label: string;
  online: boolean;
  logNowBlocked: boolean;
  onDelete: (entryId: string, position: number) => Promise<void>;
  onLogNow: (item: DayItem, handlers: CopyHandlers) => void;
}) {
  // The last copy made from this row: the day it was saved to and when.
  const [logged, setLogged] = useState<{ day: string; at: Date } | null>(null);
  const logNow = useRef<HTMLButtonElement>(null);
  // Set when the sheet closes; focus returns once the button is enabled again.
  const refocusLogNow = useRef(false);
  const [focusTick, setFocusTick] = useState(0);
  // biome-ignore lint/correctness/useExhaustiveDependencies: focusTick re-runs this when the sheet closes
  useEffect(() => {
    if (refocusLogNow.current && !logNowBlocked && online) {
      refocusLogNow.current = false;
      logNow.current?.focus();
    }
  }, [focusTick, logNowBlocked, online]);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);

  // Set when the confirmation closes, so focus returns once Delete is back and enabled.
  const refocus = useRef(false);
  useEffect(() => {
    if (refocus.current && !confirming && !busy) {
      refocus.current = false;
      trigger.current?.focus();
    }
  }, [confirming, busy]);

  const cancel = () => {
    refocus.current = true;
    setConfirming(false);
  };
  const confirm = async () => {
    setBusy(true);
    setFailed(false);
    try {
      await onDelete(entryId, item.position);
    } catch {
      setFailed(true);
      setBusy(false);
      cancel();
    }
  };

  return (
    <div className="food-item-panel">
      <div className="food-item-actions">
        {confirming ? (
          // biome-ignore lint/a11y/useSemanticElements: a labelled group of two buttons, not a fieldset
          <div
            role="group"
            aria-label={`Confirm delete ${label}`}
            className="food-item-confirm"
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                e.stopPropagation();
                cancel();
              }
            }}
          >
            <button
              type="button"
              className="food-item-delete-yes"
              // biome-ignore lint/a11y/noAutofocus: the confirmation just opened; keyboard users continue from it
              autoFocus
              disabled={!online || busy}
              onClick={confirm}
            >
              Yes, delete
            </button>
            <button type="button" onClick={cancel} disabled={busy}>
              Cancel
            </button>
          </div>
        ) : (
          <button
            ref={trigger}
            type="button"
            className="food-item-delete"
            aria-label={`Delete ${label}`}
            disabled={!online || busy}
            onClick={() => setConfirming(true)}
          >
            Delete
          </button>
        )}
        {!confirming && (
          <button
            ref={logNow}
            type="button"
            className="food-item-log-now"
            aria-label={`Log ${label} now`}
            disabled={!online || logNowBlocked}
            onClick={() =>
              onLogNow(item, {
                onSaved: (day, at) => setLogged({ day, at }),
                onClosed: () => {
                  refocusLogNow.current = true;
                  setFocusTick((t) => t + 1);
                },
              })
            }
          >
            Log now
          </button>
        )}
      </div>
      <p role="status" className="food-item-logged">
        {logged &&
          `Logged ${logged.day === localDate(logged.at) ? "today" : fullDay(logged.day)} at ${time(logged.at)}`}
      </p>
      {failed && (
        <p role="alert" className="food-item-error">
          {DELETE_FAILED} {label}. Try again.
        </p>
      )}
    </div>
  );
}

/** The item's per-calorie bar for the band that's on: right of the 1× line the food is ahead of its calories, left it is behind; the ratio is printed after the well. */
function Meter({
  item,
  selected,
  targets,
}: {
  item: DayItem;
  selected: RatioBand;
  targets: ResolvedTargets;
}) {
  const bar = ratioBar(selected, item, targets);
  return (
    <span data-meter-row className="meter-row">
      <span data-meter role="img" aria-label={bar.label} className="meter">
        <span data-half="left" className="meter-half">
          {bar.left > 0 && (
            <span
              data-fill="calories"
              className="meter-fill"
              style={{ width: `${bar.left * 100}%` }}
            />
          )}
        </span>
        <span data-centre className="meter-centre" />
        <span data-half="right" className="meter-half">
          {bar.right > 0 && (
            <span
              data-fill={selected}
              className="meter-fill"
              style={{ width: `${bar.right * 100}%` }}
            />
          )}
        </span>
      </span>
      {/* Empty for 0 kcal, but still there so every row's 1× line sits in the same place. */}
      <span
        {...(bar.text ? { "data-ratio": "" } : {})}
        aria-hidden="true"
        className="meter-ratio num"
      >
        {bar.text}
      </span>
    </span>
  );
}

function Item({
  entryId,
  item,
  selected,
  targets,
  online,
  leaving,
  open,
  onToggle,
  onClose,
  onDelete,
  logNowBlocked,
  onLogNow,
}: {
  entryId: string;
  item: DayItem;
  selected: RatioBand | null;
  targets: ResolvedTargets;
  online: boolean;
  logNowBlocked: boolean;
  onLogNow: (item: DayItem, handlers: CopyHandlers) => void;
  leaving: boolean;
  open: boolean;
  onToggle: () => void;
  onClose: () => void;
  onDelete: (entryId: string, position: number) => Promise<void>;
}) {
  const label = foodLabel(item);

  return (
    <li
      data-item
      className={[
        "food-item",
        open && "food-item-open",
        leaving && "food-item-leaving",
      ]
        .filter(Boolean)
        .join(" ")}
      onKeyDown={(e) => {
        if (e.key === "Escape" && open) {
          onClose();
          e.currentTarget
            .querySelector<HTMLElement>("button[aria-expanded]")
            ?.focus();
        }
      }}
    >
      <button
        type="button"
        className="food-item-row button-plain"
        data-row={itemKey(entryId, item.position)}
        aria-expanded={open}
        onClick={onToggle}
      >
        <span className="food-item-lines">
          <span data-line className="food-item-line">
            <span data-item-name className="food-item-name">
              {label}
            </span>
            <span className="num">
              {item.estimated && (
                <span role="img" aria-label="about" className="approx">
                  ≈
                </span>
              )}
              {formatKcalGrouped(item.kcal)} kcal
            </span>
          </span>
          <span data-line className="food-item-line food-item-detail">
            <span data-item-detail className="num">
              {formatGrams(item.grams)} g
              {item.portionEstimated && (
                <>
                  {" "}
                  <span className="mark">est. portion</span>
                </>
              )}
              {selected === "fruitVeg"
                ? item.fruitVegG > 0 && ", all fruit & veg"
                : `, ${formatProtein(item.protein)} g protein`}
            </span>
          </span>
          {selected && (
            <Meter item={item} selected={selected} targets={targets} />
          )}
        </span>
        <svg
          className="food-item-chevron"
          data-chevron
          viewBox="0 0 24 24"
          width="24"
          height="24"
          aria-hidden="true"
        >
          <path
            d="m6 9 6 6 6-6"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </button>
      {open && (
        <ItemPanel
          entryId={entryId}
          item={item}
          label={label}
          online={online}
          logNowBlocked={logNowBlocked}
          onDelete={onDelete}
          onLogNow={onLogNow}
        />
      )}
    </li>
  );
}

/** Entries newest first, each with all its items. */
export function EntryList({
  entries,
  selected,
  targets,
  online,
  leaving,
  onDelete,
  logNowBlocked,
  onLogNow,
}: {
  entries: DayEntry[];
  /** The band that's on, whose per-calorie ratio each row shows. */
  selected: RatioBand | null;
  targets: ResolvedTargets;
  online: boolean;
  leaving: ReadonlySet<string>;
  onDelete: (entryId: string, position: number) => Promise<void>;
  /** A lookup is running or a sheet is open. */
  logNowBlocked: boolean;
  onLogNow: (item: DayItem, handlers: CopyHandlers) => void;
}) {
  // One row is open at a time across every entry.
  const [openKey, setOpenKey] = useState<string | null>(null);
  return (
    <>
      {!online && <p className="food-item-offline">You're offline</p>}
      <ul className="entries">
        {newestFirst(entries).map((entry) => {
          const kcal = entryTotals(
            entry.items.filter(
              (i) => !leaving.has(itemKey(entry.id, i.position)),
            ),
          ).kcal;
          return (
            <li key={entry.id} data-entry className="entry">
              <h3 className="entry-title">
                <time className="entry-time" dateTime={entry.loggedAt}>
                  {time(entry.loggedAt)}
                </time>{" "}
                <span className="entry-total num">
                  {formatKcalGrouped(kcal)} kcal
                </span>
              </h3>
              <ul className="food-items">
                {entry.items.map((item) => {
                  const key = itemKey(entry.id, item.position);
                  return (
                    <Item
                      key={item.position}
                      entryId={entry.id}
                      item={item}
                      selected={selected}
                      targets={targets}
                      online={online}
                      leaving={leaving.has(key)}
                      open={openKey === key}
                      onToggle={() =>
                        setOpenKey((k) => (k === key ? null : key))
                      }
                      onClose={() => setOpenKey(null)}
                      onDelete={onDelete}
                      logNowBlocked={logNowBlocked}
                      onLogNow={onLogNow}
                    />
                  );
                })}
              </ul>
            </li>
          );
        })}
      </ul>
    </>
  );
}
