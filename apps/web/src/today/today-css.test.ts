import { describe, expect, it } from "vitest";
import {
  declsFor,
  px,
  readStyle,
  readTokens,
  readWeb,
  stripComments,
} from "../styles/css-test-utils";

const css = () => stripComments(readWeb("src/today/today.css"));

const bodyOf = (selector: RegExp) =>
  [...css().matchAll(/([^{}]+)\{([^{}]*)\}/g)]
    .filter((m) => selector.test((m[1] ?? "").trim()))
    .map((m) => m[2] ?? "")
    .join(";");

/** The body of the rule whose selector list names exactly this selector. */
const bodyOfExact = (selector: string) =>
  [...css().matchAll(/([^{}]+)\{([^{}]*)\}/g)]
    .filter((m) =>
      (m[1] ?? "")
        .split(",")
        .map((s) => s.trim())
        .includes(selector),
    )
    .map((m) => m[2] ?? "")
    .join(";");

describe("today.css", () => {
  it("is loaded by the Today screen", () => {
    expect(readWeb("src/today/today.tsx")).toMatch(
      /import\s+["']\.\/today\.css["']/,
    );
  });

  it("pins the composer to the bottom on the ground colour", () => {
    const rule = [...css().matchAll(/([^{}]+)\{([^{}]*)\}/g)].find((m) =>
      /composer/.test(m[1] ?? ""),
    );
    expect(rule, "a .today-composer rule").toBeDefined();
    const body = rule?.[2] ?? "";
    expect(body).toMatch(/position:\s*(sticky|fixed)/);
    expect(body).toMatch(/bottom:\s*0/);
    expect(body).toMatch(/background:\s*var\(--color-surface-ground\)/);
  });

  it("styles the over and reached stickers with their tokens", () => {
    expect(css()).toMatch(/var\(--color-sticker-over\)/);
    expect(css()).toMatch(/var\(--color-sticker-reached\)/);
  });

  it("draws the entry's share as a repeating pattern", () => {
    expect(css()).toMatch(
      /\.pillar-hatch[^{}]*\{[^}]*(repeating-linear-gradient)/,
    );
  });

  it("sets the whole pillar row, sub-label and stickers in tabular numerals", () => {
    expect(bodyOf(/^\.pillar$/)).toMatch(
      /font-variant-numeric:\s*tabular-nums/,
    );
  });

  it("keeps the hatch in a band under the text, since stripes behind it fall below 4.5:1", () => {
    const hatch = bodyOf(/^\.pillar-hatch$/);
    expect(hatch).toMatch(/height:/);
    expect(hatch).not.toMatch(/inset-block/);
    expect(hatch).toMatch(/bottom:\s*0/);
  });
});

describe("today.css compact pillar band", () => {
  const pillar = () => declsFor(css(), ".pillar");

  it("is 56 px tall at the default text size and grows, not clips, with larger text; the hatch band stays at its bottom edge", () => {
    expect(pillar()["min-height"]).toBe("56px");
    expect(pillar().height).toBeUndefined();
    expect(pillar()["box-sizing"]).toBe("border-box");
    expect(declsFor(css(), ".pillar-hatch").height).toBe("var(--space-8)");
  });

  it("puts the name and its sticker on row 1, the sub-label under them and the figure at the right", () => {
    expect(declsFor(css(), ".pillar-name")["grid-row"]).toBe("1");
    expect(declsFor(css(), ".pillar-stickers")["grid-row"]).toBe("1");
    expect(declsFor(css(), ".pillar-sublabel")["grid-row"]).toBe("2");
    const figure = declsFor(css(), ".pillar-figure");
    expect(figure["grid-column"]).toBe("3");
    expect(figure["grid-row"]).toBe("1 / span 2");
  });

  it("sets the figure at 2 rem on one line beside a shrinkable text column (the 375 px fit itself is a manual check)", () => {
    const figure = declsFor(css(), ".pillar-figure");
    expect(figure["white-space"]).toBe("nowrap");
    expect(figure["font-size"]).toBe("var(--font-size-figure-min)");
    const tokens = readTokens(readStyle("tokens.css"));
    expect(px(tokens.light["--font-size-figure-min"])).toBeLessThanOrEqual(32);
    expect(declsFor(css(), ".pillar-name")["min-width"]).toBe("0");
    expect(declsFor(css(), ".pillar-stickers")["min-width"]).toBe("0");
  });

  it("keeps the Set a target link within the band, its 48 px hit area drawn around it", () => {
    expect(declsFor(css(), ".pillar-set-target")["min-height"]).toBe("0");
    const hit = declsFor(css(), ".pillar-set-target::after");
    expect(hit.height).toBe("var(--touch-target)");
    expect(hit.top).toBe("50%");
    expect(hit.transform).toBe("translateY(-50%)");
  });
});

describe("today.css composer bar", () => {
  const composer = () => declsFor(css(), ".today-composer");

  it("is 12 px above and below the 48 px field, with the safe area added under it and no other fixed gap", () => {
    expect(composer()["padding-top"]).toBe("var(--space-12)");
    expect(composer()["padding-bottom"]).toBe(
      "calc(var(--space-12) + env(safe-area-inset-bottom))",
    );
    expect(composer().padding).toBeUndefined();
  });
});

describe("today.css journal rows", () => {
  it("makes a row at least 56 px tall and its button the whole row", () => {
    const body = bodyOfExact(".entries .food-item-row");
    expect(body).toMatch(/min-(height|block-size):\s*56px/);
    expect(body).not.toMatch(/(^|;|\s)(height|block-size):/);
    expect(body).not.toMatch(/overflow:\s*hidden/);
    expect(body).toMatch(/width:\s*100%/);
  });

  it("lets a name and line 2 wrap instead of cutting them off", () => {
    const rules = [
      ".entries .food-item-row",
      ".entries .food-item-name",
      ".entries .food-item-line",
      ".entries .food-item-detail",
    ]
      .map(bodyOfExact)
      .join(";");
    expect(rules).not.toMatch(/white-space:\s*nowrap/);
    expect(rules).not.toMatch(/text-overflow/);
    expect(rules).not.toMatch(/overflow:\s*hidden/);
  });

  it("flips the chevron when the row is open, so colour is not the only cue", () => {
    expect(css()).toMatch(
      /\[aria-expanded="true"\][^{}]*\.food-item-chevron[^{}]*\{[^}]*rotate\(180deg\)/,
    );
  });

  it("keeps a one-line row within 56 px by setting its own line height, not the inherited 1.5", () => {
    const body = bodyOfExact(".entries .food-item-row");
    const lh = Number(/line-height:\s*([\d.]+)\s*(;|$)/.exec(body)?.[1]);
    expect(lh, "a unitless line-height on the row").toBeGreaterThan(0);
    // Line 1 is 16 px, line 2 is 14 px, plus 8 px of padding above and below.
    expect(lh * (16 + 14) + 16).toBeLessThanOrEqual(56);
  });

  it("styles line 2 itself rather than borrowing the preview sheet's rule", () => {
    const body = bodyOfExact(".entries .food-item-detail");
    expect(body).toMatch(/font-size:\s*var\(--font-size-secondary\)/);
    expect(body).toMatch(/color:\s*var\(--color-ink-muted\)/);
  });

  it("keeps the open row's Delete and confirmation buttons at least 48 x 48", () => {
    for (const body of [
      bodyOf(/^\.food-item-delete$/),
      bodyOf(/food-item-confirm button/),
    ]) {
      expect(body).toMatch(/min-(width|inline-size):\s*var\(--touch-target\)/);
      expect(body).toMatch(/min-(height|block-size):\s*var\(--touch-target\)/);
    }
  });
});

describe("today.css log now control", () => {
  it("is at least 48 x 48 and uses action, not danger", () => {
    const body = bodyOf(/^\.food-item-log-now$/);
    expect(body).toMatch(/min-(width|inline-size):\s*var\(--touch-target\)/);
    expect(body).toMatch(/min-(height|block-size):\s*var\(--touch-target\)/);
    expect(body).not.toMatch(/--color-danger/);
  });
});

describe("today.css delete control", () => {
  it("is at least 48 x 48 and uses danger, not action", () => {
    const body = bodyOf(/^\.food-item-delete$/);
    expect(body).toMatch(/min-(width|inline-size):\s*var\(--touch-target\)/);
    expect(body).toMatch(/min-(height|block-size):\s*var\(--touch-target\)/);
    expect(body).toMatch(/var\(--color-danger\)/);
    expect(body).not.toMatch(/--color-action/);
  });

  it("has a visible border like the app's other buttons", () => {
    const body = bodyOf(/^\.food-item-delete$/);
    expect(body).toMatch(/border:\s*var\(--border-heavy\) solid/);
    expect(body).toMatch(/border-radius:\s*var\(--radius-control\)/);
  });

  it("colours the delete error with danger", () => {
    expect(bodyOf(/^\.food-item-error$/)).toMatch(/var\(--color-danger\)/);
  });

  it("lets the row leave in 160 ms, and not at all under reduced motion", () => {
    expect(bodyOf(/^\.food-item-leaving$/)).toMatch(/var\(--motion-press\)/);
    expect(readWeb("src/styles/base.css")).toMatch(
      /prefers-reduced-motion:\s*reduce/,
    );
  });
});

describe("today.css header controls", () => {
  it.each([".today-day-button", ".today-settings"])(
    "makes %s 48 x 48",
    (cls) => {
      const body = bodyOfExact(cls);
      expect(body).toMatch(/border:/);
      expect(body).toMatch(
        /(min-)?(width|inline-size):\s*var\(--touch-target\)/,
      );
      expect(body).toMatch(
        /(min-)?(height|block-size):\s*var\(--touch-target\)/,
      );
    },
  );

  it("styles the journal's own item rows, since the preview sheet no longer shares them", () => {
    expect(bodyOfExact(".entries .food-items")).toMatch(/list-style:\s*none/);
    expect(bodyOfExact(".entries .food-item-row")).toMatch(/display:\s*grid/);
    expect(bodyOfExact(".entries .food-item")).toMatch(/border-top:/);
    expect(bodyOfExact(".entries .food-item-name")).toMatch(/display:\s*flex/);
  });
});

describe("today.css visual separation", () => {
  it("centres a band's text: equal padding above and below, the hatch drawn over the bottom padding", () => {
    expect(declsFor(css(), ".pillar").padding).toBe(
      "var(--space-4) var(--space-16)",
    );
  });

  it("draws the line between bands as a gap outside them, so it takes no room from their padding", () => {
    const pillars = declsFor(css(), ".pillars");
    expect(pillars.display).toBe("grid");
    expect(pillars.gap).toBe("var(--border-heavy)");
    expect(pillars.background).toBe("var(--color-line-strong)");
    expect(css()).not.toMatch(/\.pillar\s*\+\s*\.pillar/);
  });

  it("spaces the major sections further apart than the parts inside them", () => {
    expect(declsFor(css(), ".price-card").margin).toBe(
      "var(--space-24) 0 var(--space-32)",
    );
  });

  it("starts each meal with a heavy line and drops its first item's hairline", () => {
    const entry = declsFor(css(), ".entry");
    expect(entry["border-top"]).toBe(
      "var(--border-heavy) solid var(--color-line-strong)",
    );
    expect(
      declsFor(css(), ".entries .food-item:first-child")["border-top"],
    ).toBe("0");
  });

  it("hangs the meal's time from that line as a tag in the group size", () => {
    const time = declsFor(css(), ".entry-time");
    expect(time.background).toBe("var(--color-line-strong)");
    expect(time.color).toBe("var(--color-surface-ground)");
    expect(time["font-size"]).toBe("var(--font-size-group)");
  });

  it("keeps the meal total quiet and lowercase in the body face", () => {
    const total = declsFor(css(), ".entry-total");
    expect(total["font-family"]).toBe("var(--font-body)");
    expect(total["text-transform"]).toBe("none");
    expect(total.color).toBe("var(--color-ink-muted)");
  });

  it("raises the open row so its Delete belongs to it", () => {
    expect(declsFor(css(), ".entries .food-item-open").background).toBe(
      "var(--color-surface-raised)",
    );
  });

  it("outlines the band that's on with 2 px of ink, and no other", () => {
    const on = declsFor(css(), '.pillar-button[aria-pressed="true"]::after');
    expect(on["box-shadow"]).toBe(
      "inset 0 0 0 var(--border-heavy) var(--color-ink)",
    );
    expect(declsFor(css(), ".pillar-button")["box-shadow"]).toBeUndefined();
  });

  it("paints the outline over the bar's fill, not under it, so it runs round the whole band", () => {
    // The bar is a negative-z child of the button, so a shadow on the button itself is covered by the fill.
    expect(
      declsFor(css(), '.pillar-button[aria-pressed="true"]')["box-shadow"],
    ).toBeUndefined();
    const on = declsFor(css(), '.pillar-button[aria-pressed="true"]::after');
    expect(on.content).toBe('""');
    expect(on.position).toBe("absolute");
    expect(on.inset).toBe("0");
    expect(on["pointer-events"]).toBe("none");
    expect(Number(on["z-index"])).toBeGreaterThan(0);
  });

  it("draws the keyboard focus ring inside the band, clear of the card's clipping and the pressed outline", () => {
    const focus = declsFor(css(), ".pillar-button:focus-visible");
    expect(focus["outline-offset"]).toMatch(/^-/);
    expect(focus.outline).toContain("var(--color-action)");
    expect(focus["z-index"]).toBeDefined();
  });

  it("draws the bars glyph as an outline when off and white on an ink circle when on", () => {
    expect(declsFor(css(), '.pillar-glyph[data-glyph="on"]').background).toBe(
      "var(--color-ink)",
    );
    expect(declsFor(css(), '.pillar-glyph[data-glyph="on"]').color).toBe(
      "var(--color-surface-raised)",
    );
    expect(declsFor(css(), ".pillar-glyph").color).toBe(
      "var(--color-ink-muted-on-pillar)",
    );
  });

  it("edges the composer with a heavy line across the screen", () => {
    const composer = declsFor(css(), ".today-composer");
    expect(composer["border-top"]).toBe(
      "var(--border-heavy) solid var(--color-line-strong)",
    );
    expect(composer["margin-inline"]).toBe("calc(-1 * var(--screen-margin))");
    expect(composer["padding-inline"]).toBe("var(--screen-margin)");
  });
});
