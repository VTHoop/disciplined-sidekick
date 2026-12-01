import {
  bandCaption,
  entryTotals,
  type FoodPreview,
  previewFromSavedItem,
  type RatioBand,
  type ResolvedTargets,
  type Totals,
} from "@disciplined-sidekick/core";
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router";
import { useAuth } from "../auth/auth-context";
import { fullDay, shortDay } from "../day-label";
import type { FoodApi } from "../food/food-api";
import {
  type CopyHandlers,
  FoodLog,
  type FoodLogHandle,
} from "../food/food-log";
import type { DayEntriesStore, DayEntry, DayItem } from "./entries-store";
import { EntryList, itemKey, newestFirst } from "./entry-list";
import { PriceCard } from "./price-card";
import type { SharedTargets } from "./shared-targets";
import { useDay } from "./use-day";
import { useOnline } from "./use-online";
import { useTargets } from "./use-targets";
import type { ViewedDay } from "./use-viewed-day";
import "./today.css";

const LOAD_FAILED = "Couldn't load this day's totals.";
const LOADING = "Loading…";
const NOTHING_LOGGED = "Nothing logged yet. Type what you ate below.";

const LEAVE_MS = 160;
const prefersReducedMotion = () =>
  typeof window.matchMedia === "function" &&
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const asEntry = (preview: FoodPreview, loggedAt: Date): DayEntry => ({
  id: preview.entryId,
  text: preview.text,
  loggedAt: loggedAt.toISOString(),
  // The saved fields only: the lookup's path stays behind. The per-100 g values stay, so the row can be copied.
  items: preview.items.map(({ path, ...item }, position) => ({
    position,
    ...item,
  })),
});

type Loaded =
  | { status: "loading" }
  | { status: "error" }
  | {
      status: "ready";
      entries: DayEntry[];
      totals: Totals;
      targets: ResolvedTargets;
    };

/** The sheet's card when the view has moved off the sheet's day: it loads that day itself. */
function SheetDayCard({
  entries,
  day,
  targets,
  entry,
}: {
  entries: DayEntriesStore;
  day: string;
  targets: ResolvedTargets | null;
  entry: Totals;
}) {
  const { state } = useDay(entries, day);
  if (state.status === "error") {
    return <p className="today-error">{LOAD_FAILED}</p>;
  }
  if (state.status !== "ready" || !targets) {
    return <p role="status">{LOADING}</p>;
  }
  return (
    <PriceCard
      totals={entryTotals(state.entries.flatMap((e) => e.items))}
      targets={targets}
      entry={entry}
    />
  );
}

/**
 * Today: the viewed day's heading with its Previous day, Next day and Settings
 * controls, the three pillars against their targets, that day's entries and
 * the composer, which logs to the viewed day.
 */
export function TodayScreen({
  food,
  entries,
  targets,
  viewed,
}: {
  food: FoodApi;
  entries: DayEntriesStore;
  targets: SharedTargets;
  viewed: ViewedDay;
}) {
  const { signOut } = useAuth();
  const day = useDay(entries, viewed.date);
  const headingRef = useRef<HTMLHeadingElement>(null);
  // Empty until the day changes, so opening Today announces nothing.
  const [announcement, setAnnouncement] = useState("");
  const shownDate = useRef(viewed.date);
  useEffect(() => {
    if (shownDate.current === viewed.date) return;
    shownDate.current = viewed.date;
    setAnnouncement(fullDay(viewed.date));
  }, [viewed.date]);
  const tgt = useTargets(targets);
  const online = useOnline();
  const foodLog = useRef<FoodLogHandle>(null);
  // The band whose per-calorie ratio the journal rows show. Not saved: nothing is on when Today opens, and it stays on across days.
  const [band, setBand] = useState<RatioBand | null>(null);
  // A lookup is running or a sheet is open: Log now waits.
  const [foodBusy, setFoodBusy] = useState(false);
  // Log now: a copy of the item, for the device's current day whichever day is viewed.
  const logNow = (item: DayItem, handlers: CopyHandlers) =>
    foodLog.current?.openCopy(
      previewFromSavedItem(item, crypto.randomUUID()),
      viewed.today,
      handlers,
    );
  // Items whose delete succeeded and whose row is still leaving.
  const [leaving, setLeaving] = useState<ReadonlySet<string>>(new Set());
  const focusAfter = useRef<string | "list" | null>(null);

  const deleteItem = async (entryId: string, position: number) => {
    // The focus target is read before the await, from the list the user saw.
    const shown =
      day.state.status === "ready"
        ? newestFirst(day.state.entries).flatMap((e) =>
            e.items.map((i) => itemKey(e.id, i.position)),
          )
        : [];
    const key = itemKey(entryId, position);
    const at = shown.indexOf(key);
    const next = shown[at + 1] ?? shown[at - 1] ?? "list";
    await entries.deleteItem(entryId, position);
    focusAfter.current = next;
    const finish = () => {
      day.remove(entryId, position);
      setLeaving((s) => new Set([...s].filter((k) => k !== key)));
    };
    setLeaving((s) => new Set(s).add(key));
    if (prefersReducedMotion()) finish();
    else setTimeout(finish, LEAVE_MS);
  };

  const days = day.state.status === "ready" ? day.state.entries : null;
  // biome-ignore lint/correctness/useExhaustiveDependencies: runs when the entries change
  useEffect(() => {
    const target = focusAfter.current;
    if (!target || leaving.size > 0) return;
    focusAfter.current = null;
    const el =
      target === "list"
        ? document.getElementById("food-journal")
        : document.querySelector<HTMLElement>(`[data-row="${target}"]`);
    el?.focus();
  }, [days, leaving]);

  const loaded: Loaded =
    day.state.status === "error" || tgt.state.status === "error"
      ? { status: "error" }
      : day.state.status === "ready" && tgt.state.status === "ready"
        ? {
            status: "ready",
            entries: day.state.entries,
            totals: entryTotals(
              day.state.entries.flatMap((e) =>
                e.items.filter((i) => !leaving.has(itemKey(e.id, i.position))),
              ),
            ),
            targets: tgt.state.targets,
          }
        : { status: "loading" };

  // A band whose target was cleared can't stay on.
  const shownBand =
    loaded.status === "ready" && band !== null && loaded.targets[band] !== null
      ? band
      : null;

  const retry = () => {
    if (day.state.status === "error") day.retry();
    if (tgt.state.status === "error") tgt.retry();
  };

  return (
    <main className="today">
      <header className="today-header">
        <div className="today-title">
          <h1 ref={headingRef} tabIndex={-1}>
            <span data-short-date aria-hidden="true">
              {shortDay(viewed.date, viewed.today)}
            </span>
            <span className="sr-only">{fullDay(viewed.date)}</span>
          </h1>
          {!viewed.isToday && (
            <button
              type="button"
              className="today-back"
              onClick={() => {
                // Focus lands on the heading, which reads the date; the status region stays quiet.
                shownDate.current = viewed.today;
                viewed.backToToday();
                headingRef.current?.focus();
              }}
            >
              Back to today
            </button>
          )}
        </div>
        <button
          type="button"
          className="today-day-button"
          aria-label="Previous day"
          onClick={viewed.previous}
        >
          <svg aria-hidden="true" viewBox="0 0 24 24" focusable="false">
            <path d="M15 5l-7 7 7 7" />
          </svg>
        </button>
        {/* aria-disabled, not disabled: disabling the focused button would drop focus to the page. */}
        <button
          type="button"
          className="today-day-button"
          aria-label="Next day"
          aria-disabled={viewed.isToday || undefined}
          onClick={() => {
            if (!viewed.isToday) viewed.next();
          }}
        >
          <svg aria-hidden="true" viewBox="0 0 24 24" focusable="false">
            <path d="M9 5l7 7-7 7" />
          </svg>
        </button>
        <Link to="/settings" className="today-settings" aria-label="Settings">
          <svg aria-hidden="true" viewBox="0 0 24 24" focusable="false">
            <path d="M10.2 4.6 L10.5 2.1 L13.5 2.1 L13.8 4.6 L15.9 5.5 L17.9 4.0 L20.0 6.1 L18.5 8.1 L19.4 10.2 L21.9 10.5 L21.9 13.5 L19.4 13.8 L18.5 15.9 L20.0 17.9 L17.9 20.0 L15.9 18.5 L13.8 19.4 L13.5 21.9 L10.5 21.9 L10.2 19.4 L8.1 18.5 L6.1 20.0 L4.0 17.9 L5.5 15.9 L4.6 13.8 L2.1 13.5 L2.1 10.5 L4.6 10.2 L5.5 8.1 L4.0 6.1 L6.1 4.0 L8.1 5.5Z" />
            <circle cx="12" cy="12" r="3" />
          </svg>
        </Link>
      </header>
      <p role="status" className="sr-only" data-day-announcer>
        {announcement}
      </p>

      {loaded.status === "loading" && <p role="status">{LOADING}</p>}
      {loaded.status === "error" && (
        <div role="alert" className="today-error">
          <p>{LOAD_FAILED}</p>
          <button type="button" onClick={retry}>
            Retry
          </button>
        </div>
      )}
      {loaded.status === "ready" && (
        <>
          <PriceCard
            totals={loaded.totals}
            targets={loaded.targets}
            selected={shownBand}
            onSelect={(kind) => setBand((b) => (b === kind ? null : kind))}
          />
          <section aria-labelledby="food-journal">
            <h2 id="food-journal" tabIndex={-1}>
              Food journal
            </h2>
            {loaded.entries.length === 0 ? (
              <p>{NOTHING_LOGGED}</p>
            ) : (
              <>
                {(["protein", "fruitVeg"] as const).some(
                  (kind) => loaded.targets[kind] !== null,
                ) && (
                  <p
                    data-caption
                    aria-live="polite"
                    className="journal-caption"
                  >
                    {bandCaption(shownBand, loaded.targets)}
                  </p>
                )}
                <EntryList
                  entries={loaded.entries}
                  selected={shownBand}
                  targets={loaded.targets}
                  online={online}
                  leaving={leaving}
                  onDelete={deleteItem}
                  logNowBlocked={foodBusy}
                  onLogNow={logNow}
                />
              </>
            )}
          </section>
        </>
      )}

      <div className="today-composer" data-composer>
        <FoodLog
          ref={foodLog}
          onBusyChange={setFoodBusy}
          api={food}
          day={viewed.date}
          currentDay={viewed.today}
          onSignIn={signOut}
          onSaved={(preview, date, loggedAt) =>
            day.add(asEntry(preview, loggedAt), date)
          }
          renderCard={(preview, sheetDay) => {
            if (loaded.status === "error") {
              return <p className="today-error">{LOAD_FAILED}</p>;
            }
            if (sheetDay !== viewed.date) {
              // The view moved on under the open sheet: the card shows the sheet's own day.
              return (
                <SheetDayCard
                  entries={entries}
                  day={sheetDay}
                  targets={
                    tgt.state.status === "ready" ? tgt.state.targets : null
                  }
                  entry={preview.totals}
                />
              );
            }
            if (loaded.status === "loading") {
              return <p role="status">{LOADING}</p>;
            }
            return (
              <PriceCard
                totals={loaded.totals}
                targets={loaded.targets}
                entry={preview.totals}
              />
            );
          }}
        />
      </div>
    </main>
  );
}
