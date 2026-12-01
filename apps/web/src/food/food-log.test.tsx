import type { FoodPreview } from "@disciplined-sidekick/core";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { createFakeFood, type FakeFood, samplePreview } from "./fake-food";
import { FoodLog } from "./food-log";

const TEXT = "2 eggs and 150 g blueberries";
const NO_FOOD =
  "Couldn't find any food in that. Try e.g. '2 eggs and 150 g blueberries'.";
const LOOKUP_FAILED = "Couldn't log that. Check your connection and try again.";
const SAVE_FAILED = "Couldn't save that. Check your connection and try again.";
const SESSION_EXPIRED = "Your session expired. Sign in again.";

function setup({
  food = createFakeFood(),
  now = () => new Date(2026, 9, 28, 12, 0),
  day = "2026-10-28",
  currentDay = "2026-10-28",
  onSignIn = () => {},
}: {
  food?: FakeFood;
  now?: () => Date;
  day?: string;
  currentDay?: string;
  onSignIn?: () => void;
} = {}) {
  const user = userEvent.setup();
  const ui = (d: string) => (
    <FoodLog
      api={food}
      now={now}
      day={d}
      currentDay={currentDay}
      onSignIn={onSignIn}
    />
  );
  const view = render(ui(day));
  const showDay = (d: string) => view.rerender(ui(d));
  const field = () =>
    screen.getByRole("textbox", {
      name: "What did you eat?",
    }) as HTMLTextAreaElement;
  const logButton = () =>
    screen.getByRole("button", { name: "Log" }) as HTMLButtonElement;
  const submit = async (text = TEXT) => {
    await user.type(field(), text);
    await user.click(logButton());
  };
  const sheet = () => screen.getByRole("dialog");
  const openSheet = async (text = TEXT) => {
    await submit(text);
    return screen.findByRole("dialog");
  };
  return {
    user,
    food,
    view,
    showDay,
    field,
    logButton,
    submit,
    sheet,
    openSheet,
  };
}

/** The alert region is always present (so it is announced); this waits for its text. */
const expectAlert = (text: string) =>
  waitFor(() => expect(screen.getByRole("alert").textContent).toBe(text));

const itemRow = (dialog: HTMLElement, name: string) => {
  const row = within(dialog)
    .getAllByRole("listitem")
    .find((li) => li.textContent?.includes(name));
  if (!row) throw new Error(`no item row for ${name}`);
  return row;
};

const withEstimate = (): FoodPreview => {
  const preview = samplePreview();
  const [egg, berry] = preview.items;
  if (!egg || !berry) throw new Error("sample has two items");
  return {
    ...preview,
    items: [{ ...egg, estimated: true, fdcId: null }, berry],
  };
};

describe("placeholder", () => {
  it("asks what you ate on the current day, with no description", () => {
    const { field } = setup({ day: "2026-10-28", currentDay: "2026-10-28" });
    expect(field().placeholder).toBe("What did you eat?");
    expect(field().getAttribute("aria-describedby")).toBeNull();
  });

  it("asks the same off the current day, and describes the viewed day in full for assistive tech", () => {
    const { field } = setup({ day: "2026-11-05", currentDay: "2026-11-06" });
    expect(field().placeholder).toBe("What did you eat?");
    const description = screen.getByText("Add to Thursday, November 5");
    expect(field().getAttribute("aria-describedby")).toBe(description.id);
    expect(description.classList.contains("sr-only")).toBe(true);
  });

  it("keeps the label as the field's accessible name, hidden from sight", () => {
    setup({ day: "2026-11-05", currentDay: "2026-11-06" });
    const label = screen.getByText("What did you eat?", { selector: "label" });
    expect(label.classList.contains("sr-only")).toBe(true);
    expect(screen.getByRole("textbox", { name: "What did you eat?" })).toBe(
      (label as HTMLLabelElement).control,
    );
  });
});

describe("input", () => {
  it.each(["", "   ", "\t  "])(
    "disables Log for blank or whitespace-only input %j, so no AI call is made",
    async (text) => {
      const { user, field, logButton, food } = setup();
      if (text) await user.type(field(), text);
      expect(logButton().disabled).toBe(true);
      await user.type(field(), "{Enter}");
      expect(food.parse).not.toHaveBeenCalled();
    },
  );

  it("enables Log once there is text", async () => {
    const { user, field, logButton } = setup();
    await user.type(field(), "egg");
    expect(logButton().disabled).toBe(false);
  });

  it("is a multi-line text field that asks the keyboard for a new-line Enter", () => {
    const { field } = setup();
    expect(field().tagName).toBe("TEXTAREA");
    expect(field().getAttribute("enterkeyhint")).toBe("enter");
  });

  it("inserts a new line on Enter instead of submitting", async () => {
    const { user, field, food } = setup();
    await user.type(field(), "2 eggs{Enter}toast");
    expect(field().value).toBe("2 eggs\ntoast");
    expect(food.parse).not.toHaveBeenCalled();
  });

  it("submits with the Log button", async () => {
    const { user, field, food, logButton } = setup();
    await user.type(field(), TEXT);
    await user.click(logButton());
    expect(food.parse).toHaveBeenCalledWith(TEXT);
  });

  it.each([
    ["Ctrl", "{Control>}{Enter}{/Control}"],
    ["Cmd", "{Meta>}{Enter}{/Meta}"],
  ])("submits with %s+Enter", async (_, keys) => {
    const { user, field, food } = setup();
    await user.type(field(), `${TEXT}${keys}`);
    expect(food.parse).toHaveBeenCalledWith(TEXT);
  });

  it.each(["", "  \n ", "\t"])(
    "Ctrl+Enter does nothing for blank text %j",
    async (text) => {
      const { user, field, food } = setup();
      if (text) await user.type(field(), text);
      await user.type(field(), "{Control>}{Enter}{/Control}");
      expect(food.parse).not.toHaveBeenCalled();
    },
  );

  it("Ctrl+Enter does nothing while parsing", async () => {
    const food = createFakeFood();
    food.holdParse();
    const { submit, field } = setup({ food });
    await submit();
    fireEvent.keyDown(field(), { key: "Enter", ctrlKey: true });
    expect(food.parse).toHaveBeenCalledOnce();
  });

  it("Ctrl+Enter does nothing while the preview sheet is open", async () => {
    const { openSheet, field, food } = setup();
    await openSheet();
    fireEvent.keyDown(field(), { key: "Enter", ctrlKey: true });
    expect(food.parse).toHaveBeenCalledOnce();
  });

  it("sends the text as typed, so the server applies the 2000 character limit before trimming", async () => {
    const { user, field, food, logButton } = setup();
    const padded = `${"\n".repeat(2100)}egg`;
    await user.click(field());
    await user.paste(padded);
    await user.click(logButton());
    expect(food.parse).toHaveBeenCalledWith(padded);
  });

  it("keeps a pasted multi-line list's line breaks", async () => {
    const { user, field, food, logButton } = setup();
    await user.click(field());
    await user.paste("2 eggs\n150 g blueberries\ntoast");
    await user.click(logButton());
    expect(field().value).toBe("2 eggs\n150 g blueberries\ntoast");
    expect(food.parse).toHaveBeenCalledWith("2 eggs\n150 g blueberries\ntoast");
  });

  it("keeps the line breaks when a parse fails", async () => {
    const food = createFakeFood();
    food.respondWith({ ok: false, reason: "failed" });
    const { user, field, logButton } = setup({ food });
    await user.type(field(), "2 eggs{Enter}toast");
    await user.click(logButton());
    await expectAlert(LOOKUP_FAILED);
    expect(field().value).toBe("2 eggs\ntoast");
  });

  it("keeps the line breaks when a save fails", async () => {
    const food = createFakeFood();
    const { user, field, logButton } = setup({ food });
    await user.type(field(), "2 eggs{Enter}toast");
    await user.click(logButton());
    food.failNextSave();
    await user.click(await screen.findByRole("button", { name: "Done" }));
    await expectAlert(SAVE_FAILED);
    await user.click(screen.getByRole("button", { name: "Undo" }));
    expect(field().value).toBe("2 eggs\ntoast");
  });

  it("clears a multi-line entry after a successful save", async () => {
    const { user, field, logButton } = setup();
    await user.type(field(), "2 eggs{Enter}toast");
    await user.click(logButton());
    await user.click(await screen.findByRole("button", { name: "Done" }));
    await waitFor(() => expect(field().value).toBe(""));
  });
});

describe("while parsing", () => {
  it("disables the field and Log and announces the busy state", async () => {
    const food = createFakeFood();
    food.holdParse();
    const { submit, field, logButton } = setup({ food });
    await submit();

    expect(field().disabled).toBe(true);
    expect(logButton().disabled).toBe(true);
    expect(
      screen.getByRole("form", { name: "Log food" }).getAttribute("aria-busy"),
    ).toBe("true");
    expect(screen.getByRole("status").textContent).toMatch(/looking up/i);
  });

  it("cannot be submitted twice", async () => {
    const food = createFakeFood();
    food.holdParse();
    const { submit } = setup({ food });
    await submit();
    fireEvent.submit(screen.getByRole("form", { name: "Log food" }));
    expect(food.parse).toHaveBeenCalledOnce();
  });

  it("clears the busy state when the preview arrives", async () => {
    const { openSheet } = setup();
    await openSheet();
    expect(
      screen.getByRole("form", { name: "Log food" }).getAttribute("aria-busy"),
    ).not.toBe("true");
  });
});

describe("the preview sheet", () => {
  it("is a labelled modal dialog", async () => {
    const { openSheet } = setup();
    const dialog = await openSheet();
    expect(dialog.getAttribute("aria-modal")).toBe("true");
    const labelId = dialog.getAttribute("aria-labelledby");
    expect(labelId).toBeTruthy();
    expect(
      document.getElementById(labelId ?? "")?.textContent?.trim(),
    ).toBeTruthy();
  });

  it("does not show the typed text", async () => {
    const { openSheet } = setup();
    const dialog = await openSheet();
    expect(dialog.textContent).not.toContain(TEXT);
  });

  it("shows each item with its grams, kcal, protein and fruit/veg grams", async () => {
    const { openSheet } = setup();
    const dialog = await openSheet();
    expect(within(dialog).getAllByRole("listitem")).toHaveLength(2);

    const eggs = itemRow(dialog, "2 eggs").textContent ?? "";
    expect(
      (
        within(dialog).getByRole("textbox", {
          name: "Grams of 2 eggs",
        }) as HTMLInputElement
      ).value,
    ).toBe("100");
    expect(eggs).toContain("143 kcal");
    expect(eggs).toContain("12.6 g protein");
    expect(eggs).toContain("0 g fruit/veg");

    const berries = itemRow(dialog, "150 g blueberries").textContent ?? "";
    expect(berries).toContain("86 kcal");
    expect(berries).toContain("1.1 g protein");
    expect(berries).toContain("150 g fruit/veg");
  });

  it("shows the entry's totals for kcal, protein and fruit/veg grams", async () => {
    const { openSheet } = setup();
    const dialog = await openSheet();
    const totals =
      within(dialog).getByRole("region", { name: "Entry total" }).textContent ??
      "";
    expect(totals).toContain("229 kcal");
    expect(totals).toContain("13.7 g protein");
    expect(totals).toContain("150 g fruit/veg");
  });

  it("marks an estimated item with ≈ before its kcal, read as about, and its explanation", async () => {
    const food = createFakeFood(withEstimate());
    const { openSheet } = setup({ food });
    const dialog = await openSheet();

    const eggs = itemRow(dialog, "2 eggs");
    expect(within(eggs).queryByText("Estimated")).toBeNull();
    expect(within(eggs).getByLabelText("about").textContent).toBe("≈");
    expect(eggs.querySelector("[data-item-kcal]")?.textContent).toMatch(/^≈/);
    expect(eggs.textContent).toContain(
      "No USDA match, so this is an AI estimate.",
    );

    const berries = itemRow(dialog, "150 g blueberries");
    expect(within(berries).queryByLabelText("about")).toBeNull();
    expect(within(berries).queryByText("Fruit/veg")).toBeNull();
    expect(berries.textContent).not.toContain("No USDA match");
  });

  describe("brand and restaurant items", () => {
    const withBrandItems = (): FoodPreview => {
      const preview = samplePreview();
      const [egg, berry] = preview.items;
      if (!egg || !berry) throw new Error("sample has two items");
      return {
        ...preview,
        items: [
          {
            ...egg,
            name: "Chobani plain greek yogurt",
            canonicalName: "plain greek yogurt",
            brand: "Chobani",
            path: "branded",
            source: "branded",
            fdcId: 2755837,
          },
          {
            ...berry,
            name: "Chobani Pura Vida provençale",
            canonicalName: "provençale vegetables",
            brand: "Pura Vida",
            path: "branded",
            source: "estimated",
            estimated: true,
            fdcId: null,
          },
          {
            ...egg,
            name: "Chipotle white rice",
            canonicalName: "white rice",
            brand: "Chipotle",
            path: "restaurant",
            source: "estimated",
            estimated: true,
            fdcId: null,
          },
        ],
      };
    };

    it("shows the brand followed by the capitalised canonical name, not the display name", async () => {
      const { openSheet } = setup({ food: createFakeFood(withBrandItems()) });
      const dialog = await openSheet();
      const text = dialog.textContent ?? "";
      expect(text).toContain("Chobani Plain greek yogurt");
      expect(text).toContain("Pura Vida Provençale vegetables");
      expect(text).toContain("Chipotle White rice");
      expect(text).not.toContain("Chobani plain greek yogurt");
    });

    it("still shows a generic item by its display name", async () => {
      const { openSheet } = setup();
      const dialog = await openSheet();
      expect(dialog.textContent).toContain("2 eggs");
    });

    it("explains a branded miss with the brand's name", async () => {
      const { openSheet } = setup({ food: createFakeFood(withBrandItems()) });
      const dialog = await openSheet();
      const row = itemRow(dialog, "Pura Vida Provençale vegetables");
      expect(within(row).getByLabelText("about")).toBeTruthy();
      expect(row.textContent).toContain(
        "No Pura Vida match in USDA, so this is an AI estimate.",
      );
    });

    it("explains a restaurant item as an AI estimate", async () => {
      const { openSheet } = setup({ food: createFakeFood(withBrandItems()) });
      const dialog = await openSheet();
      const row = itemRow(dialog, "Chipotle White rice");
      expect(within(row).getByLabelText("about")).toBeTruthy();
      expect(row.textContent).toContain(
        "Restaurant item, so this is an AI estimate.",
      );
      expect(row.textContent).not.toContain("No USDA match");
    });

    it("gives a branded USDA match no ≈ and no reason line", async () => {
      const { openSheet } = setup({ food: createFakeFood(withBrandItems()) });
      const dialog = await openSheet();
      const row = itemRow(dialog, "Chobani Plain greek yogurt");
      expect(within(row).queryByLabelText("about")).toBeNull();
      expect(row.textContent).not.toMatch(/AI estimate/);
    });
  });

  it("marks guessed grams with est. portion, separately from ≈", async () => {
    const food = createFakeFood(withEstimate());
    const { openSheet } = setup({ food });
    const dialog = await openSheet();

    const eggs = itemRow(dialog, "2 eggs");
    expect(within(eggs).getByText("est. portion")).toBeTruthy();
    expect(within(eggs).getByLabelText("about")).toBeTruthy();
    const berries = itemRow(dialog, "150 g blueberries");
    expect(within(berries).queryByText("est. portion")).toBeNull();
  });

  it("shows no Estimated or Fruit/veg stickers, keeping the fruit/veg grams in the detail line", async () => {
    const food = createFakeFood(withEstimate());
    const { openSheet } = setup({ food });
    const dialog = await openSheet();
    expect(within(dialog).queryByText("Estimated")).toBeNull();
    expect(dialog.querySelector(".sticker")).toBeNull();
    // Only the est. portion mark is left, on the eggs.
    expect(dialog.querySelectorAll("[data-sticker]")).toHaveLength(1);
    expect(itemRow(dialog, "150 g blueberries").textContent).toContain(
      "150 g fruit/veg",
    );
  });

  it("moves focus into the sheet when it opens", async () => {
    const { openSheet } = setup();
    const dialog = await openSheet();
    await waitFor(() =>
      expect(dialog.contains(document.activeElement)).toBe(true),
    );
  });

  it("reaches Undo and Done from the keyboard", async () => {
    const { openSheet, user } = setup();
    const dialog = await openSheet();
    const reached = new Set<string>();
    for (let i = 0; i < 6; i++) {
      await user.tab();
      if (dialog.contains(document.activeElement)) {
        reached.add(document.activeElement?.textContent?.trim() ?? "");
      }
    }
    expect(reached).toContain("Done");
    expect(reached).toContain("Undo");
  });
});

describe("Done", () => {
  it("saves all previewed items as one entry, then closes and clears the field", async () => {
    const { openSheet, user, food, field } = setup();
    await openSheet();
    await user.click(screen.getByRole("button", { name: "Done" }));

    expect(food.save).toHaveBeenCalledOnce();
    const [saved] = food.save.mock.calls[0] ?? [];
    expect(saved?.items).toHaveLength(2);
    expect(saved?.entryId).toBe(samplePreview().entryId);
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(field().value).toBe("");
    expect(document.activeElement).toBe(field());
  });

  it("saves to the day named on the sheet, even if the viewed day moves on before Done", async () => {
    const { openSheet, showDay, user, food } = setup({ day: "2026-10-28" });
    await openSheet();
    showDay("2026-10-29");
    await user.click(screen.getByRole("button", { name: "Done" }));
    expect(food.save.mock.calls[0]?.[1]).toBe("2026-10-28");
  });

  it("takes the day when the entry is submitted, not when the lookup answers", async () => {
    const food = createFakeFood();
    const release = food.holdParse();
    const { submit, showDay, user } = setup({ food, day: "2026-10-28" });
    await submit();
    showDay("2026-10-29");
    await act(async () => release());
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText("For Wed, Oct 28")).toBeTruthy();
    await user.click(within(dialog).getByRole("button", { name: "Done" }));
    expect(food.save.mock.calls[0]?.[1]).toBe("2026-10-28");
  });

  it("saves to a past viewed day, whatever the device clock says", async () => {
    const { openSheet, user, food } = setup({
      day: "2026-10-25",
      currentDay: "2026-10-28",
    });
    await openSheet();
    await user.click(screen.getByRole("button", { name: "Done" }));
    expect(food.save.mock.calls[0]?.[1]).toBe("2026-10-25");
  });

  it("names the day on the sheet, the current day included, and reads the full date", async () => {
    const { openSheet, sheet } = setup({
      day: "2026-10-28",
      currentDay: "2026-10-28",
    });
    await openSheet();
    expect(within(sheet()).getByText("For Wed, Oct 28")).toBeTruthy();
    expect(within(sheet()).getByText("For Wednesday, October 28")).toBeTruthy();
  });

  it("adds the year to the sheet's day when it is not the current year", async () => {
    const { openSheet, sheet } = setup({
      day: "2025-12-30",
      currentDay: "2026-10-28",
    });
    await openSheet();
    expect(within(sheet()).getByText("For Tue, Dec 30, 2025")).toBeTruthy();
  });

  it("keeps the sheet's day when the viewed day changes under it", async () => {
    const { openSheet, showDay, sheet } = setup({ day: "2026-10-28" });
    await openSheet();
    showDay("2026-10-29");
    expect(within(sheet()).getByText("For Wed, Oct 28")).toBeTruthy();
  });

  it("saves only once when pressed twice", async () => {
    const food = createFakeFood();
    const release = food.holdSave();
    const { openSheet, user } = setup({ food });
    await openSheet();
    const done = screen.getByRole("button", { name: "Done" });
    await user.dblClick(done);
    fireEvent.click(done);
    expect(food.save).toHaveBeenCalledOnce();
    await act(async () => release());
  });

  it("keeps the sheet open and announces an error when the save fails", async () => {
    const food = createFakeFood();
    food.failNextSave();
    const { openSheet, user } = setup({ food });
    await openSheet();
    await user.click(screen.getByRole("button", { name: "Done" }));

    await expectAlert(SAVE_FAILED);
    expect(screen.getByRole("dialog")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Done" }));
    expect(food.save).toHaveBeenCalledTimes(2);
  });

  it("says the same thing for a lost connection as for a rejected save", async () => {
    const food = createFakeFood();
    food.failNextSave("network");
    const { openSheet, user } = setup({ food });
    await openSheet();
    await user.click(screen.getByRole("button", { name: "Done" }));
    await expectAlert(SAVE_FAILED);
    expect(screen.getByRole("dialog")).toBeTruthy();
  });

  it("shows a saved entry as saved when the API confirmed it after a lost response", async () => {
    // The API reports ok for a recovered save; the UI cannot tell and shows no error.
    const food = createFakeFood();
    const { openSheet, user } = setup({ food });
    await openSheet();
    await user.click(screen.getByRole("button", { name: "Done" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(screen.getByRole("alert").textContent).toBe("");
  });

  it("asks to sign in again when the session expired, with no connection advice", async () => {
    const food = createFakeFood();
    food.failNextSave("session");
    const onSignIn = vi.fn();
    const { openSheet, user } = setup({ food, onSignIn });
    await openSheet();
    await user.click(screen.getByRole("button", { name: "Done" }));

    await expectAlert(SESSION_EXPIRED);
    expect(screen.getByRole("alert").textContent).not.toMatch(/connection/i);
    // The preview is not preserved.
    expect(screen.queryByRole("dialog")).toBeNull();
    await user.click(screen.getByRole("button", { name: "Sign in" }));
    expect(onSignIn).toHaveBeenCalledOnce();
  });

  it("announces the failure through an alert that already exists, so nothing changes visually", async () => {
    const food = createFakeFood();
    food.failNextSave("network");
    const { openSheet, user } = setup({ food });
    await openSheet();
    const alert = screen.getByRole("alert");
    expect(alert.textContent).toBe("");
    await user.click(screen.getByRole("button", { name: "Done" }));
    await expectAlert(SAVE_FAILED);
    // The same node was updated in place: screen readers announce a change in a live region.
    expect(screen.getByRole("alert")).toBe(alert);
  });

  it("keeps keyboard focus on Done while saving and after a failed save", async () => {
    const food = createFakeFood();
    food.failNextSave();
    const { openSheet, user } = setup({ food });
    await openSheet();
    const done = screen.getByRole("button", { name: "Done" });
    done.focus();
    await user.keyboard("{Enter}");
    await expectAlert(SAVE_FAILED);
    expect(document.activeElement).toBe(done);
  });

  it("marks Done as unavailable while saving", async () => {
    const food = createFakeFood();
    const release = food.holdSave();
    const { openSheet, user } = setup({ food });
    await openSheet();
    const done = screen.getByRole("button", { name: "Done" });
    await user.click(done);
    expect(done.getAttribute("aria-disabled")).toBe("true");
    expect(document.activeElement).toBe(done);
    await act(async () => release());
  });
});

describe("parse and the session", () => {
  it("asks to sign in again when parse reports an expired session", async () => {
    const food = createFakeFood();
    food.respondWith({ ok: false, reason: "session" });
    const onSignIn = vi.fn();
    const { submit, user } = setup({ food, onSignIn });
    await submit();

    await expectAlert(SESSION_EXPIRED);
    await user.click(screen.getByRole("button", { name: "Sign in" }));
    expect(onSignIn).toHaveBeenCalledOnce();
  });
});

describe("closing without saving", () => {
  const expectBackToField = async (
    food: FakeFood,
    field: () => HTMLTextAreaElement,
  ) => {
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(food.save).not.toHaveBeenCalled();
    expect(field().value).toBe(TEXT);
    expect(field().disabled).toBe(false);
    expect(document.activeElement).toBe(field());
  };

  it("Undo saves nothing and returns to the field with the text intact", async () => {
    const { openSheet, user, food, field } = setup();
    await openSheet();
    await user.click(screen.getByRole("button", { name: "Undo" }));
    await expectBackToField(food, field);
  });

  it("Escape acts as Undo", async () => {
    const { openSheet, user, food, field } = setup();
    await openSheet();
    await user.keyboard("{Escape}");
    await expectBackToField(food, field);
  });

  it("the dialog's own cancel event acts as Undo", async () => {
    const { openSheet, food, field } = setup();
    const dialog = await openSheet();
    fireEvent(dialog, new Event("cancel", { cancelable: true }));
    await expectBackToField(food, field);
  });

  it("the back button acts as Undo", async () => {
    const { openSheet, food, field } = setup();
    await openSheet();
    act(() => {
      window.dispatchEvent(new PopStateEvent("popstate"));
    });
    await expectBackToField(food, field);
  });

  it("swiping the sheet down acts as Undo", async () => {
    const { openSheet, food, field } = setup();
    const dialog = await openSheet();
    fireEvent.pointerDown(dialog, { pointerId: 1, clientY: 100 });
    fireEvent.pointerMove(dialog, { pointerId: 1, clientY: 260 });
    fireEvent.pointerUp(dialog, { pointerId: 1, clientY: 260 });
    await expectBackToField(food, field);
  });

  it("a short drag does not close the sheet", async () => {
    const { openSheet } = setup();
    const dialog = await openSheet();
    fireEvent.pointerDown(dialog, { pointerId: 1, clientY: 100 });
    fireEvent.pointerMove(dialog, { pointerId: 1, clientY: 120 });
    fireEvent.pointerUp(dialog, { pointerId: 1, clientY: 120 });
    expect(screen.getByRole("dialog")).toBeTruthy();
  });

  it("closing the app with the sheet open saves nothing", async () => {
    const { openSheet, food, view } = setup();
    await openSheet();
    view.unmount();
    expect(food.save).not.toHaveBeenCalled();
  });

  it("Undo makes no call, so the lookups it cached stay cached", async () => {
    const { openSheet, user, food } = setup();
    await openSheet();
    food.parse.mockClear();
    await user.click(screen.getByRole("button", { name: "Undo" }));
    expect(food.parse).not.toHaveBeenCalled();
    expect(food.save).not.toHaveBeenCalled();
  });

  it("a resubmit after Undo parses again", async () => {
    const { openSheet, user, food, logButton } = setup();
    await openSheet();
    await user.click(screen.getByRole("button", { name: "Undo" }));
    await user.click(logButton());
    expect(food.parse).toHaveBeenCalledTimes(2);
    expect(await screen.findByRole("dialog")).toBeTruthy();
  });
});

describe("failures", () => {
  it("shows the no-food message, keeps the text and saves nothing", async () => {
    const food = createFakeFood();
    food.respondWith({ ok: false, reason: "no_food" });
    const { submit, field } = setup({ food });
    await submit("hello there");

    await expectAlert(NO_FOOD);
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(field().value).toBe("hello there");
    expect(field().disabled).toBe(false);
    expect(food.save).not.toHaveBeenCalled();
  });

  it("shows a retry message for a failed lookup, keeps the text and saves nothing", async () => {
    const food = createFakeFood();
    food.respondWith({ ok: false, reason: "failed" });
    const { submit, field, logButton } = setup({ food });
    await submit();

    await expectAlert(LOOKUP_FAILED);
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(field().value).toBe(TEXT);
    expect(logButton().disabled).toBe(false);
    expect(food.save).not.toHaveBeenCalled();
  });

  it("announces errors through a live region that exists before the error", async () => {
    const food = createFakeFood();
    food.respondWith({ ok: false, reason: "failed" });
    const { submit } = setup({ food });
    const live = screen.getByRole("alert");
    expect(live).toBeTruthy();
    await submit();
    await waitFor(() => expect(live?.textContent).toBe(LOOKUP_FAILED));
  });

  it("clears the error on the next submit", async () => {
    const food = createFakeFood();
    food.respondWith({ ok: false, reason: "failed" });
    const { submit, user, logButton } = setup({ food });
    await submit();
    await expectAlert(LOOKUP_FAILED);
    food.respondWith({ ok: true, preview: samplePreview() });
    await user.click(logButton());
    await screen.findByRole("dialog");
    expect(screen.queryByText(LOOKUP_FAILED)).toBeNull();
  });
});
