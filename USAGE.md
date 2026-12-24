# Using the widgets

- [Customizing the CSS](#customizing-the-css)
- [Customizing the JavaScript](#customizing-the-javascript)

## Customizing the CSS

The widgets ship a neutral skin driven entirely by **CSS custom properties**.
You theme them by overriding those variables — you never fork or edit the
component stylesheets. This keeps upgrades painless: new versions can restyle
internals as long as the variable contract holds.

### How the styles are layered

Three things stack, in this order:

1. **Library base CSS** — `choices.js` and `flatpickr`'s own stylesheets. They
   own layout (positioning, sizing, the calendar grid). Import them first.
2. **This package's skin** — `styles/select.css` and `styles/flatpickr.css`.
   They restate only colour, radius, and border, each value reading a `--sw-*`
   variable.
3. **Your theme** — the `--sw-*` variables you set. `styles/variables.css` ships
   defaults; your overrides win by coming later or by higher specificity.

```js
import "choices.js/public/assets/styles/choices.css";
import "flatpickr/dist/flatpickr.css";
import "@propitech/stimulus-widgets/styles/all.css"; // variables + both skins
```

`all.css` is `variables.css` + `select.css` + `flatpickr.css`. Import the pieces
individually if you only use one widget.

### Variable reference

| Variable                | Default (light) | Paints                                 |
| ----------------------- | --------------- | -------------------------------------- |
| `--sw-surface`          | `#ffffff`       | Control and calendar background        |
| `--sw-surface-emphasis` | `#f3f4f6`       | Hover / raised rows                    |
| `--sw-surface-inset`    | `#f9fafb`       | Dropdown and popup panel               |
| `--sw-text`             | `#111827`       | Primary text                           |
| `--sw-muted`            | `#6b7280`       | Weekdays, disabled days, separators    |
| `--sw-border`           | `#d1d5db`       | Hairlines                              |
| `--sw-border-strong`    | `#9ca3af`       | Emphasised borders                     |
| `--sw-accent`           | `#4f46e5`       | Selected fill, focus ring, "today"     |
| `--sw-accent-contrast`  | `#ffffff`       | Text/number on an accent fill          |
| `--sw-accent-soft`      | `#e0e7ff`       | In-range tint                          |
| `--sw-accent-emphasis`  | `#4338ca`       | Accent hover                           |
| `--sw-radius`           | `0.5rem`        | Corner radius                          |
| `--sw-ring-width`       | `1px`           | Focus ring width                       |
| `--sw-shadow`           | (elevation)     | Calendar / dropdown shadow             |
| `--sw-font`             | `inherit`       | Calendar header month/year font family |

`styles/variables.css` also ships a `.dark` block that flips every colour, so a
single rule set serves both themes — you do not write light and dark rules, only
light and dark **variable values**.

### Recipe A — plain CSS

Set the variables in your own stylesheet. Put dark values under whatever selector
your app toggles for dark mode (here, a `.dark` class on an ancestor):

```css
:root {
  --sw-surface: #fffdf9;
  --sw-text: #2b2118;
  --sw-accent: #84446f; /* your brand */
  --sw-accent-contrast: #ffffff;
  --sw-accent-soft: #f0e2ec;
  --sw-radius: 0.75rem;
}

.dark {
  --sw-surface: #241c22;
  --sw-text: #f4ecf1;
  --sw-accent: #b57fa3;
  --sw-accent-soft: #3a2a34;
}
```

Prefer OS-driven dark mode? Move the dark values into a media query instead of a
class:

```css
@media (prefers-color-scheme: dark) {
  :root {
    --sw-surface: #241c22;
    /* … */
  }
}
```

### Recipe B — Tailwind

Two options, depending on how your design tokens are defined.

**Point the variables at your tokens.** If your palette is exposed as CSS
variables (Tailwind v4 `@theme`, or any token layer), just map them:

```css
:root {
  --sw-surface: var(--color-surface-50);
  --sw-text: var(--color-surface-900);
  --sw-accent: var(--color-primary-700);
  --sw-accent-contrast: #ffffff;
  --sw-accent-soft: var(--color-primary-100);
}
.dark {
  --sw-surface: var(--color-surface-800);
  --sw-accent: var(--color-primary-600);
}
```

**Re-skin with `@apply`.** If you would rather write Tailwind utilities against
the class hooks, do it in a **cascade layer that comes after `utilities`** so
your rules win by layer order without a specificity fight. This is how
dance_school themes flatpickr:

```css
@layer theme, base, components, utilities, widgets;

@layer widgets {
  .flatpickr-day.selected {
    @apply bg-primary-700 text-white dark:bg-primary-600;
  }
}
```

Import the library base CSS and this package's skin into the `components` layer,
your `@apply` overrides into the later `widgets` layer.

### Class-hook reference

For structural tweaks the variables don't cover, target these stable classes.
They are the libraries' own defaults, restated in `src/choices_config.js`
(Choices) and used as-is by flatpickr.

**Choices** — `.choices`, `.choices__inner`, `.choices.is-focused`,
`.choices__list--dropdown`, `.choices__item--choice`, `.is-highlighted`,
`.choices__list--multiple .choices__item`, `.choices__placeholder`,
`.has-no-results`.

**flatpickr** — `.flatpickr-calendar`, `.flatpickr-months`, `.flatpickr-weekday`,
`.flatpickr-day`, `.flatpickr-day.today`, `.flatpickr-day.selected`,
`.flatpickr-day.inRange`, `.flatpickr-time`, `.flatpickr-time .numInput`.

### Dark mode & contrast

The selected day / chip uses `--sw-accent` as the fill and `--sw-accent-contrast`
as the text on it. When you retheme, keep that pair AA-legible (≥ 4.5:1 for the
day number) — it is the one place a low-contrast accent shows up as an
unreadable selection.

## Customizing the JavaScript

### Options via Stimulus values

The common options are exposed as Stimulus values on the wrapper — no JavaScript
required. See the [options table in the README](README.md#options). Examples:

```html
<!-- A select without the search box, with a remove button on chips -->
<div
  data-controller="stimulus-select"
  data-stimulus-select-search-enabled-value="false"
  data-stimulus-select-remove-item-button-value="true"
>
  <select multiple name="tags">
    …
  </select>
</div>

<!-- A datepicker bounded to this year, day/month/year format -->
<div
  data-controller="datepicker"
  data-datepicker-date-format-value="d/m/Y"
  data-datepicker-min-date-value="2026-01-01"
  data-datepicker-max-date-value="2026-12-31"
>
  <input type="text" data-datepicker-target="input" autocomplete="off" />
</div>
```

### The `options` escape hatch

Choices and flatpickr accept far more options than are surfaced as values. To
pass any of them, subclass the controller and override the `options` getter — it
is merged **last**, so it wins over the defaults and the values:

```js
import { DatepickerController } from "@propitech/stimulus-widgets";

export default class extends DatepickerController {
  get options() {
    return { weekNumbers: true, locale: { firstDayOfWeek: 1 } };
  }
}
```

Register it under any identifier you like:

```js
import RangeDatepicker from "./controllers/range_datepicker_controller.js";
application.register("range-datepicker", RangeDatepicker);
```

### Extending safely — keep the contract

Every controller extends `WidgetController`, which owns the Turbo-safe lifecycle.
When you subclass, **implement `buildWidget()` and nothing else about the
lifecycle** — do not override `connect`, `disconnect`, or add your own
`turbo:before-cache` listener. `buildWidget()` returns the library instance (or a
falsy value if its target is missing); the base class builds it once, tears it
down on `turbo:before-cache` and `disconnect`, and re-inits on restore.

```js
import { WidgetController } from "@propitech/stimulus-widgets";
import SomeLibrary from "some-library";

// data-controller="some-widget" on a WRAPPER; the library reparents the input.
export default class extends WidgetController {
  static targets = ["input"];

  buildWidget() {
    if (!this.hasInputTarget) return null;
    return new SomeLibrary(this.inputTarget, { ...this.options });
  }
}
```

The rule this preserves: **the controller sits on a stable wrapper, never the
element the library moves.** Break it — bind the controller to the input the
library reparents, and destroy it on `disconnect` — and you get an infinite
`connect`/`disconnect` loop that hangs the browser. That is the bug this whole
package exists to prevent; the base class is how it stays prevented.

### Extending the avatar upload

`AvatarUploadController` is itself a base built on `WidgetController`. It wires the
shared Uppy kernel — inline Dashboard, image editor, ActiveStorage upload,
`signed_id` capture, and the same Turbo-safe lifecycle — and leaves the richer,
app-specific behaviour to a subclass through the hooks below. Override the hooks,
never the lifecycle: do not touch `connect`, `disconnect`, `buildWidget` or
`unmountWidget`.

- `coreOptions` — getter for the Uppy constructor options. It **replaces** the
  base options, so spread `super.coreOptions` (see below).
- `dashboardOptions`, `imageEditorOptions` — getters merged over the base
  Dashboard / ImageEditor options.
- `onUppy(uppy)` — runs after the base plugins are wired, to `.use()` extra
  plugins and bind extra events on the instance.
- `uploadSucceeded(file, response)` — runs after the `signed_id` is written to the
  hidden input, e.g. to submit the form.

```js
import { AvatarUploadController } from "@propitech/stimulus-widgets";
import Dashboard from "@uppy/dashboard";
import Webcam from "@uppy/webcam";

// data-controller="avatar-upload" on the wrapper (see the README markup).
export default class extends AvatarUploadController {
  get dashboardOptions() {
    return { height: 600, plugins: ["Webcam", "ImageEditor"] };
  }

  onUppy(uppy) {
    uppy.use(Webcam, { target: Dashboard, modes: ["picture"] });
  }

  uploadSucceeded() {
    this.element.closest("form")?.requestSubmit();
  }
}
```

Register the subclass under `avatar-upload` (or any identifier you like). Keep
app-only plugins such as `@uppy/webcam` in your app's own dependencies — the
package peers only the base kernel, so consumers that do not add a webcam never
pull it.

To change one Uppy option or restriction, spread both the base options and their
`restrictions`:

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

Leaving out `...super.coreOptions.restrictions` drops the one-file, file-type and
size limits.

### Using the ActiveStorage uploader outside `AvatarUploadController`

A widget that builds its own Uppy instance instead of subclassing
`AvatarUploadController` (a dropzone, say) still needs the same ActiveStorage
upload plugin. It ships as its own export, so it never has to be installed
separately:

```js
import Uppy from "@uppy/core";
import { ActiveStorageUpload } from "@propitech/stimulus-widgets";

const uppy = new Uppy();
uppy.use(ActiveStorageUpload, { directUploadUrl });
```

After a cancel, `uppy.upload()` resolves with `successful` and `failed` both
empty, so check `successful`.

Two options of the plugin set how long an upload waits, in milliseconds, before
it fails with `upload-error`:

- `timeout` (default `30 * 1000`): the wait for the `direct_uploads` answer, and
  the longest gap between two progress events while the file is sent.
- `firstProgressTimeout` (default `120 * 1000`): the wait from that answer to
  the first progress event. A file waiting for a free connection reports none.

`0` turns a wait off, and each option needs its own `0`. An app that uploads
many files at once should set the plugin's `limit` option, because a file held
by `limit` has not started its wait.

### Registration variants

**The select, datepicker and timepicker in one call** (the quick-start path):

```js
import { registerWidgets } from "@propitech/stimulus-widgets";
registerWidgets(application);
```

`registerWidgets` does not register avatar upload. Register it by hand:

```js
import { AvatarUploadController } from "@propitech/stimulus-widgets";
application.register("avatar-upload", AvatarUploadController);
```

**A subset:**

```js
registerWidgets(application, { only: ["datepicker", "timepicker"] });
```

`only` takes `stimulus-select`, `datepicker` and `timepicker` alone, so
`only: ["avatar-upload"]` registers nothing and raises no error.

**Manual, for full control or custom identifiers:**

```js
import {
  SelectController,
  DatepickerController,
  TimepickerController,
} from "@propitech/stimulus-widgets";

application.register("stimulus-select", SelectController);
application.register("datepicker", DatepickerController);
application.register("timepicker", TimepickerController);
```

The default identifiers are `stimulus-select`, `datepicker`, and `timepicker`.
Keep them if you want the markup examples to work verbatim; change them if they
collide with controllers you already have.
