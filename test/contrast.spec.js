import { test, expect } from "@playwright/test";

// The widgets' text with the package's default colours, read off the page the
// way it is painted. Each selector names the state it measures, so a state that
// wasn't reached fails instead of measuring the plain part.

// WCAG 2 contrast of a colour of `locator` against what is behind it: every
// background from <html> down to the element, over white. A canvas blends the
// transparent layers and reads every CSS colour format. `on` takes the
// backgrounds from another element, for a mark that isn't drawn on its own.
function contrast(locator, { pseudo, property = "color", colour, on } = {}) {
  return locator.evaluate(
    (element, { pseudo, property, colour, on }) => {
      const canvas = document.createElement("canvas");
      const context = canvas.getContext("2d", { willReadFrequently: true });
      const paint = (fill) => {
        context.fillStyle = fill;
        context.fillRect(0, 0, 1, 1);
      };
      const luminance = () => {
        const [r, g, b] = [...context.getImageData(0, 0, 1, 1).data].map(
          (channel) => {
            const s = channel / 255;
            return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
          },
        );
        return 0.2126 * r + 0.7152 * g + 0.0722 * b;
      };
      const behind = on
        ? (element.querySelector(on) ?? element.closest(on))
        : element;
      const backgrounds = [];
      for (let node = behind; node; node = node.parentElement) {
        backgrounds.unshift(window.getComputedStyle(node).backgroundColor);
      }
      paint("#fff");
      backgrounds.forEach(paint);
      const under = luminance();
      paint(colour ?? window.getComputedStyle(element, pseudo)[property]);
      const over = luminance();
      return (Math.max(under, over) + 0.05) / (Math.min(under, over) + 0.05);
    },
    { pseudo, property, colour, on },
  );
}

// Chromium answers getComputedStyle(input, "::placeholder") with the input's
// own style, so ask its inspector about the node that paints the placeholder.
async function placeholderColour(page, selector) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("DOM.enable");
  await cdp.send("CSS.enable");
  const { root } = await cdp.send("DOM.getDocument");
  const input = await cdp.send("DOM.querySelector", {
    nodeId: root.nodeId,
    selector,
  });
  const { node } = await cdp.send("DOM.describeNode", {
    nodeId: input.nodeId,
    depth: -1,
    pierce: true,
  });
  const placeholder = node.shadowRoots[0].children.find((child) =>
    child.attributes.includes("-webkit-input-placeholder"),
  );
  const { nodeIds } = await cdp.send("DOM.pushNodesByBackendIdsToFrontend", {
    backendNodeIds: [placeholder.backendNodeId],
  });
  const { computedStyle } = await cdp.send("CSS.getComputedStyleForNode", {
    nodeId: nodeIds[0],
  });
  return computedStyle.find((style) => style.name === "color").value;
}

async function open(page, mode) {
  // Today is 15 March 2027, inside the range picker's range.
  await page.clock.setFixedTime(new Date("2027-03-15T12:00:00"));
  await page.goto("/");
  if (mode === "dark") {
    await page.evaluate(() => document.documentElement.classList.add("dark"));
  }
}

for (const mode of ["light", "dark"]) {
  test(`the select's text is readable in ${mode} mode`, async ({ page }) => {
    await open(page, mode);
    const part = async (name, ratio, locator, options) =>
      expect
        .soft(await contrast(locator, options), name)
        .toBeGreaterThanOrEqual(ratio);

    const single = page.locator("#select-field");
    await single.locator(".choices__inner").click();
    await part(
      "highlighted placeholder option",
      4.5,
      single.locator(".choices.is-open .choices__placeholder.is-highlighted"),
    );
    await single.locator('.choices__item--choice[data-value="apple"]').hover();
    await part(
      "highlighted option",
      4.5,
      single.locator('.choices.is-open .is-highlighted[data-value="apple"]'),
    );
    await part(
      "search field",
      4.5,
      single.locator(".choices.is-open input.choices__input"),
    );
    await page.keyboard.press("Escape");

    const multiple = page.locator("#multi-field");
    const search = "#multi-field input.choices__input";
    await part("placeholder of a multiple select", 4.5, page.locator(search), {
      colour: await placeholderColour(page, search),
    });
    await multiple.locator(".choices__inner").click();
    await part(
      "option group heading",
      4.5,
      multiple.locator(".choices.is-open .choices__heading"),
    );
    await page.keyboard.press("Escape");

    const chip = page.locator("#chips-field .choices__list--multiple > div");
    await chip.click({ position: { x: 5, y: 5 } });
    await part(
      "clicked chip",
      4.5,
      page.locator("#chips-field .choices__item.is-highlighted"),
    );

    await part(
      "disabled single select",
      3,
      page.locator(
        "#disabled-field .is-disabled .choices__list--single .choices__item",
      ),
    );
    await part(
      "chip of a disabled multiple select",
      3,
      page.locator(
        "#disabled-chips-field .is-disabled .choices__list--multiple .choices__item",
      ),
    );
  });

  test(`the calendar's text is readable in ${mode} mode`, async ({ page }) => {
    await open(page, mode);
    const part = async (name, ratio, locator, options) =>
      expect
        .soft(await contrast(locator, options), name)
        .toBeGreaterThanOrEqual(ratio);

    const range = page.locator("#range-field");
    await page.locator("#r").click();
    await part(
      "weekday name",
      4.5,
      range.locator("span.flatpickr-weekday").first(),
    );
    await part("month", 4.5, range.locator(".flatpickr-monthDropdown-months"));
    await part(
      "year, with both limits in it",
      4.5,
      range.locator("input.cur-year:disabled"),
    );
    await part(
      "today inside a range",
      4.5,
      range.locator(".flatpickr-day.today.inRange"),
    );
    await part(
      "day outside the month inside a range",
      4.5,
      range
        .locator(".flatpickr-day.nextMonthDay.inRange:not(.endRange)")
        .first(),
    );
    await part(
      "end of a range outside the month",
      4.5,
      range.locator(".flatpickr-day.nextMonthDay.selected.endRange"),
    );
    const outside = range.locator(".flatpickr-day.prevMonthDay").first();
    await outside.hover();
    await part(
      "day outside the month under the pointer",
      4.5,
      range.locator(".flatpickr-day.prevMonthDay:hover:not(.inRange)"),
    );
    await page.mouse.move(0, 0);
    await outside.focus();
    await part(
      "day outside the month with the focus",
      4.5,
      range.locator(".flatpickr-day.prevMonthDay:focus:not(:hover)"),
    );

    const single = page.locator("#date-field");
    await page.locator("#d").click();
    await page.mouse.move(0, 0);
    await part("year", 4.5, single.locator("input.cur-year:enabled"));
    const today = single.locator(
      ".flatpickr-day.today:not(.selected, .inRange)",
    );
    await part("today", 4.5, today);
    await today.hover();
    await part(
      "today under the pointer",
      4.5,
      single.locator(".flatpickr-day.today:hover:not(.selected)"),
    );
    await page.mouse.move(0, 0);
    await part(
      "selected day's fill on the calendar",
      3,
      single.locator(".flatpickr-day.selected:not(:focus, :hover)"),
      { property: "backgroundColor", on: ".flatpickr-calendar" },
    );
    const selected = single.locator(".flatpickr-day.selected");
    await selected.focus();
    await part(
      "selected day with the focus",
      4.5,
      single.locator(".flatpickr-day.selected:focus:not(:hover)"),
    );
    await selected.hover();
    await part(
      "selected day under the pointer",
      4.5,
      single.locator(".flatpickr-day.selected:hover"),
    );
  });
}

test("the arrow of a single select is visible in dark mode", async ({
  page,
}) => {
  await open(page, "dark");
  const field = page.locator("#select-field");

  expect
    .soft(
      await contrast(field.locator(".choices:not(.is-open)"), {
        pseudo: "::after",
        property: "borderTopColor",
        on: ".choices__inner",
      }),
      "closed",
    )
    .toBeGreaterThanOrEqual(3);

  await field.locator(".choices__inner").click();
  expect
    .soft(
      await contrast(field.locator(".choices.is-open"), {
        pseudo: "::after",
        property: "borderBottomColor",
        on: ".choices__inner",
      }),
      "open",
    )
    .toBeGreaterThanOrEqual(3);
});
