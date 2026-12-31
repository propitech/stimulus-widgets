# Theming and extending the widgets

This guide shows how to change what the widgets look like and what they do. If
you don't have one on a page yet, start with the [README](README.md#install).

## Change the colours

Set the `--sw-*` variables in a stylesheet that loads after the package's
`all.css`:

```css
:root {
  --sw-accent: #84446f;
  --sw-accent-contrast: #ffffff;
  --sw-accent-emphasis: #6b3559;
  --sw-accent-soft: #f0e2ec;
  --sw-radius: 0.75rem;
}

.dark {
  --sw-accent: #d9a3c7;
  --sw-accent-contrast: #2b1824;
  --sw-accent-emphasis: #e8c3db;
  --sw-accent-soft: #4a2f42;
}
```

Give every colour you set in `:root` a value in `.dark` too. Otherwise the light
one stays in dark mode. Keep both blocks outside any `@layer`, or the package's
defaults win.

The variables change the select, the datepicker and the timepicker. The avatar
upload doesn't use them: it has Uppy's own stylesheets. The text field of a date
or time picker keeps the styles your app gives it.

These are the variables. Their light and dark defaults are in
[`styles/variables.css`](styles/variables.css).

| Variable                | What it paints                                                                             |
| ----------------------- | ------------------------------------------------------------------------------------------ |
| `--sw-surface`          | Background of the calendar and the time popup                                              |
| `--sw-surface-inset`    | Background of the select's dropdown                                                        |
| `--sw-surface-emphasis` | Days of the month, month arrows and time fields under the pointer                          |
| `--sw-text`             | Text of the select and its options, the month, the days and the time                       |
| `--sw-muted`            | Placeholder of a single select, "no results" text, disabled days, days outside the month   |
| `--sw-border`           | Borders of the closed select, the calendar and the time popup                              |
| `--sw-accent`           | Selected day of the month, today, chips of a multiple select, border of a focused select   |
| `--sw-accent-contrast`  | Text on a selected day of the month or a chip                                              |
| `--sw-accent-emphasis`  | Selected day under the pointer, a clicked chip                                             |
| `--sw-accent-soft`      | Days of the month between the two ends of a range, except today                            |
| `--sw-radius`           | Corners of the closed select, chips, the calendar, the time popup and days outside a range |
| `--sw-ring-width`       | Width of the ring around a focused select                                                  |
| `--sw-shadow`           | Shadow of the calendar and the time popup                                                  |
| `--sw-font`             | Font of the month in the calendar header                                                   |

Some parts keep the libraries' own colours, and several are hard to read in dark
mode. Add [these rules](#restyle-a-part-the-variables-dont-reach) to make them
follow your variables.

When you pick colours, check that these pairs have a contrast of at least 4.5:1,
in light and in dark:

- `--sw-accent-contrast` on `--sw-accent`
- `--sw-accent-contrast` on `--sw-accent-emphasis`
- `--sw-accent` on `--sw-surface`

### Follow the system's dark mode

The package's dark colours apply inside an element with the class `dark`. If
your app follows the system setting instead, copy the whole `.dark` block from
[`styles/variables.css`](styles/variables.css) into a media query, after your
light values. Then change the colours you want:

```css
@media (prefers-color-scheme: dark) {
  :root {
    /* every variable of the .dark block */
  }
}
```

### Use your Tailwind colours

If your colours are CSS variables, as in a Tailwind 4 `@theme`, point the
widgets at them. Pick your own shades and check the pairs above:

```css
:root {
  --sw-accent: var(--color-primary-700);
  --sw-accent-contrast: #ffffff;
  --sw-accent-emphasis: var(--color-primary-800);
  --sw-accent-soft: var(--color-primary-100);
}

.dark {
  --sw-accent: var(--color-primary-300);
  --sw-accent-contrast: var(--color-primary-950);
  --sw-accent-emphasis: var(--color-primary-200);
  --sw-accent-soft: var(--color-primary-900);
}
```

### Import the styles of one widget

`all.css` holds the variables and the styles of the select and both pickers. If
you only use the select, import these instead:

```js
import "choices.js/public/assets/styles/choices.css";
import "@propitech/stimulus-widgets/styles/variables.css";
import "@propitech/stimulus-widgets/styles/select.css";
```

For the datepicker and the timepicker, import these:

```js
import "flatpickr/dist/flatpickr.css";
import "@propitech/stimulus-widgets/styles/variables.css";
import "@propitech/stimulus-widgets/styles/flatpickr.css";
```

Don't leave out `variables.css`: the other files take their colours from it.

## Restyle a part the variables don't reach

Write a rule for the part's class, in a stylesheet that loads after the
package's. Start with these rules. They cover most of the parts that keep the
libraries' own colours and are hard to read or stand out, mainly in dark mode:

```css
/* The highlighted and the selected option */
.choices__list[aria-expanded] .choices__item--selectable.is-highlighted,
.choices__list[aria-expanded] .choices__item--selectable.is-selected {
  background-color: var(--sw-surface-emphasis);
}

/* The border of the open dropdown */
.is-open .choices__list[aria-expanded] {
  border-color: var(--sw-border);
}

/* The search field of a single select */
.choices[data-type*="select-one"] .choices__input {
  border-color: var(--sw-border);
  background-color: transparent;
}

/* The arrow of a single select, closed and open */
.choices[data-type*="select-one"]:not(.is-open)::after {
  border-top-color: var(--sw-text);
}

.choices[data-type*="select-one"].is-open::after {
  border-bottom-color: var(--sw-text);
}

/* A disabled select */
.choices.is-disabled .choices__inner,
.choices.is-disabled .choices__input {
  background-color: var(--sw-surface-emphasis);
}

.choices.is-disabled .choices__list--single .choices__item {
  color: var(--sw-muted);
}

/* The weekday names and the year */
span.flatpickr-weekday {
  color: var(--sw-muted);
}

.flatpickr-current-month input.cur-year,
.flatpickr-current-month input.cur-year[disabled] {
  color: var(--sw-text);
}

/* Today and the days outside the month, in a range */
.flatpickr-day.inRange:not(
    .selected,
    .flatpickr-disabled,
    .today:hover,
    .today:focus
  ) {
  border-color: var(--sw-accent-soft);
  background-color: var(--sw-accent-soft);
  color: var(--sw-text);
}

/* A selected day outside the month, or with the keyboard's focus */
.flatpickr-calendar .flatpickr-day.selected:not(:hover) {
  border-color: var(--sw-accent);
  background-color: var(--sw-accent);
  color: var(--sw-accent-contrast);
}
```

You can rely on the classes below. If your rule changes nothing, the library has
a more specific one for the same part: find it in the browser's inspector and
copy its selector.

| Class                                                                     | Part                                 |
| ------------------------------------------------------------------------- | ------------------------------------ |
| `.choices`                                                                | The whole select                     |
| `.choices.is-focused`                                                     | The select while it has the focus    |
| `.choices__inner`                                                         | The box that shows the choice        |
| `.choices__placeholder`                                                   | The placeholder of a single select   |
| `.choices__input::placeholder`                                            | The placeholder of a multiple select |
| `.choices__list--multiple .choices__item`                                 | A chip in a multiple select          |
| `.choices__list--dropdown`                                                | The dropdown                         |
| `.choices__item--choice`                                                  | An option in the dropdown            |
| `.choices__list[aria-expanded] .choices__item--selectable.is-highlighted` | The highlighted option               |
| `.has-no-results`                                                         | The "no results" text                |
| `.flatpickr-calendar`                                                     | The calendar, or the time popup      |
| `.flatpickr-months`                                                       | The header with the month            |
| `span.flatpickr-weekday`                                                  | A weekday name                       |
| `.flatpickr-day`                                                          | A day                                |
| `.flatpickr-day.today`                                                    | Today                                |
| `.flatpickr-day.selected`                                                 | The selected day                     |
| `.flatpickr-day.inRange`                                                  | A day inside a range                 |
| `.flatpickr-time`                                                         | The row with the time                |
| `.flatpickr-time .numInput`                                               | The hour or the minutes              |

### Write the rules with `@apply`

With Tailwind 4, put your rules in a layer that comes after `utilities`, and
import the widgets' styles into `components`. Do this in the stylesheet that
imports Tailwind:

```css
@layer theme, base, components, utilities, widgets;

@import "tailwindcss";
@import "choices.js/public/assets/styles/choices.css" layer(components);
@import "flatpickr/dist/flatpickr.css" layer(components);
@import "@propitech/stimulus-widgets/styles/all.css" layer(components);

@layer widgets {
  .flatpickr-day {
    @apply rounded-full;
  }
}
```

Remove the JavaScript imports of those three stylesheets. Styles outside a layer
win over your `widgets` layer, so your rules would do nothing.

## Set an option that has no attribute

The options you can set in the HTML are in the [README](README.md#options). For
any other option of
[Choices](https://github.com/Choices-js/Choices#configuration-options) or
[flatpickr](https://flatpickr.js.org/options/), subclass the controller and
return the option from `options`. What you return there wins over the defaults
and over the attributes. This datepicker selects a range, in weeks that start on
Monday:

```js
// range_datepicker_controller.js
import { DatepickerController } from "@propitech/stimulus-widgets";

export default class extends DatepickerController {
  get options() {
    return { mode: "range", locale: { firstDayOfWeek: 1 } };
  }
}
```

Don't override `connect` or `disconnect` in your class: they build and remove
the widget.

Register it under a name of your choice:

```js
import RangeDatepickerController from "./range_datepicker_controller.js";

application.register("range-datepicker", RangeDatepickerController);
```

Then use that name in every attribute, not only in `data-controller`. If one
still says `data-datepicker-target`, no calendar appears and you get no error.

```html
<div
  data-controller="range-datepicker"
  data-range-datepicker-date-format-value="d/m/Y"
  data-range-datepicker-min-date-value="01/01/2027"
  data-range-datepicker-max-date-value="31/12/2027"
>
  <input type="text" data-range-datepicker-target="input" autocomplete="off" />
</div>
```

Write the earliest and latest dates in the picker's own date format, as here.
With `d/m/Y`, a limit written `2027-01-01` is read as another date, without an
error.

To change every datepicker without touching the HTML, register your class as
`datepicker` after you call `registerWidgets`. It then replaces the package's
controller.

## Extend the avatar upload

`AvatarUploadController` doesn't read `options`. Subclass it and override the
hooks you need:

- `dashboardOptions` and `imageEditorOptions` return options for Uppy's
  [Dashboard](https://uppy.io/docs/dashboard/) and
  [Image Editor](https://uppy.io/docs/image-editor/). They're added to the
  package's own.
- `onUppy(uppy)` runs once the package's plugins are in place. Add your own
  plugins and event listeners there.
- `uploadSucceeded(file, response)` runs after each successful upload, when the
  hidden input already holds the `signed_id`.
- `coreOptions` returns the options of Uppy itself. It replaces the package's,
  so start from `super.coreOptions`.

Don't override `connect`, `disconnect`, `buildWidget` or `unmountWidget`.

This one adds a webcam and submits the form after the upload. Install
`@uppy/webcam` in your app first, because this package doesn't bring it.

```js
// avatar_upload_controller.js
import { AvatarUploadController } from "@propitech/stimulus-widgets";
import Dashboard from "@uppy/dashboard";
import Webcam from "@uppy/webcam";
import "@uppy/webcam/css/style.min.css";

export default class extends AvatarUploadController {
  get dashboardOptions() {
    return { height: 600 };
  }

  onUppy(uppy) {
    uppy.use(Webcam, { target: Dashboard, modes: ["picture"] });
  }

  uploadSucceeded() {
    this.element.closest("form")?.requestSubmit();
  }
}
```

Register it as `avatar-upload` to keep the HTML from the
[README](README.md#avatar-upload). Under another name, that name goes in every
attribute.

To change one of Uppy's restrictions, copy the package's restrictions too.
Without them, the limits on the number of files, their type and their size are
gone.

```js
import { AvatarUploadController } from "@propitech/stimulus-widgets";

export default class extends AvatarUploadController {
  get coreOptions() {
    return {
      ...super.coreOptions,
      restrictions: {
        ...super.coreOptions.restrictions,
        minFileSize: 10 * 1024,
      },
    };
  }
}
```

## Register only some widgets, or rename them

Pass the names you want to `registerWidgets`:

```js
import { registerWidgets } from "@propitech/stimulus-widgets";

registerWidgets(application, { only: ["datepicker", "timepicker"] });
```

`only` takes `stimulus-select`, `datepicker` and `timepicker`. Any other name is
ignored without an error, `avatar-upload` included.

If a name is already taken in your app, leave it out of `only`. Register the
controller yourself under another name, and use that name in every attribute:

```js
import { SelectController } from "@propitech/stimulus-widgets";

application.register("fancy-select", SelectController);
```

`@propitech/stimulus-widgets` imports the libraries of every widget. If your app
doesn't have them all installed, the build fails. Import the controllers you use
from their own paths instead, and register them yourself:

```js
import DatepickerController from "@propitech/stimulus-widgets/controllers/datepicker";

application.register("datepicker", DatepickerController);
```

The other paths are `controllers/select`, `controllers/timepicker`,
`controllers/avatar-upload`, `controllers/widget` for `WidgetController`, and
`uppy/active-storage-upload` for `ActiveStorageUpload`.

## Wrap another library

Extend `WidgetController` when a library moves or rebuilds the element you give
it. Write `buildWidget()`, and return the library's instance or, if the target
is missing, `null`. The instance needs a `destroy()` method.

```js
// some_widget_controller.js
import { WidgetController } from "@propitech/stimulus-widgets";
import SomeLibrary from "some-library";

export default class extends WidgetController {
  static targets = ["input"];

  buildWidget() {
    if (!this.hasInputTarget) return null;
    return new SomeLibrary(this.inputTarget);
  }
}
```

Put `data-controller` on an element around the one the library moves. On the
moved element itself, the controller connects and disconnects forever and the
browser hangs.

```html
<div data-controller="some-widget">
  <input type="text" data-some-widget-target="input" />
</div>
```

`WidgetController` already removes the widget before Turbo caches the page and
builds it again afterwards. Don't override `connect` or `disconnect`, and don't
listen to `turbo:before-cache` yourself.

## Upload to ActiveStorage from your own Uppy

If you build your own Uppy instance, a dropzone for example, add the package's
upload plugin to it:

```js
import Uppy from "@uppy/core";
import { ActiveStorageUpload } from "@propitech/stimulus-widgets";

const uppy = new Uppy();
uppy.use(ActiveStorageUpload, {
  directUploadUrl: "/rails/active_storage/direct_uploads",
});
```

To know that a file was uploaded, check `successful` in the result of
`uppy.upload()`. An empty `failed` isn't enough, because after a cancel both are
empty.

An upload that waits too long fails with Uppy's `upload-error` event. Two
options set the waits, in milliseconds:

- `timeout` is the wait for Rails to answer, and then the longest gap between
  two progress events while the file is sent. The default is 30 seconds.
- `firstProgressTimeout` is the wait from that answer to the first progress
  event. The default is 120 seconds.

`0` turns off that one wait, so set both to `0` to have none.

If your users upload many files at once, set `limit` to the number that may
upload at the same time. The others wait their turn, and that time doesn't count
towards a timeout.
