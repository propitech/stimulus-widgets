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

async function open(page, mode) {
  // Today is 15 March 2027.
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

    const chip = page.locator("#chips-field .choices__list--multiple > div");
    await chip.click({ position: { x: 5, y: 5 } });
    await part(
      "clicked chip",
      4.5,
      page.locator("#chips-field .choices__item.is-highlighted"),
    );
  });

  test(`the calendar's text is readable in ${mode} mode`, async ({ page }) => {
    await open(page, mode);
    const part = async (name, ratio, locator, options) =>
      expect
        .soft(await contrast(locator, options), name)
        .toBeGreaterThanOrEqual(ratio);

    const single = page.locator("#date-field");
    await page.locator("#d").click();
    await page.mouse.move(0, 0);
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
    await single.locator(".flatpickr-day.selected").hover();
    await part(
      "selected day under the pointer",
      4.5,
      single.locator(".flatpickr-day.selected:hover"),
    );
  });
}
