# @propitech/stimulus-widgets

[Stimulus](https://stimulus.hotwired.dev) controllers for a select you can
search, a date picker, a time picker and an avatar upload with an image editor.
They wrap [Choices.js](https://github.com/Choices-js/Choices),
[flatpickr](https://flatpickr.js.org) and [Uppy](https://uppy.io), and work with
or without Turbo.

## Install

Your app needs a JavaScript bundler, such as esbuild, Vite, Rollup or Webpack.
Install the package from GitHub, with the libraries it uses:

```sh
npm install "github:propitech/stimulus-widgets#v0.4.5" \
  @hotwired/stimulus choices.js flatpickr \
  @uppy/core @uppy/dashboard @uppy/image-editor @rails/activestorage
```

If you want only some of the widgets, install Stimulus and the libraries they
use, then follow
[Register only some widgets](USAGE.md#register-only-some-widgets-or-rename-them)
and [Import the styles of one widget](USAGE.md#import-the-styles-of-one-widget).
The select uses `choices.js`, both pickers use `flatpickr`, and the avatar
upload uses the last four packages.

If your app uses SimpleForm, add the gem too, and run `bundle install`:

```ruby
gem "stimulus_widgets", github: "propitech/stimulus-widgets", tag: "v0.4.5"
```

To update, change the tag in `package.json` and in the `Gemfile`, and install
again. Keep both at the same tag.

## Release a version

Raise the version in `lib/stimulus_widgets/version.rb`, in `package.json` and in
the two install lines above (`npm install` and `gem`). Run
`npm install --package-lock-only` to update `package-lock.json` too. Merge that,
then run this on an up-to-date `main`:

```sh
gem_push=no bundle exec rake release
```

It creates the tag and pushes it. It reads only `version.rb`, so check
`package.json` and the two install lines yourself. It stops if a tracked file has
uncommitted changes, but it does not notice a file you have not added to git.

Tag a version only with this command, never with another script. The gem is never
published.

## Register the widgets

Do this where your app starts Stimulus. If it already has an `application`, use
that one:

```js
import { Application } from "@hotwired/stimulus";
import { registerWidgets } from "@propitech/stimulus-widgets";

const application = Application.start();
registerWidgets(application);
```

Then import the styles, with the two libraries first:

```js
import "choices.js/public/assets/styles/choices.css";
import "flatpickr/dist/flatpickr.css";
import "@propitech/stimulus-widgets/styles/all.css";
```

If your app builds its CSS separately, import the same three paths in your
stylesheet with `@import`, in the same order.

## Add a select or a picker

In HTML, put `data-controller` on an element around the field. If you put it on
the field itself, the select does nothing and a picker hangs the browser,
because the library moves the field.

```html
<div data-controller="stimulus-select">
  <select name="lesson[studio_id]">
    <option value="1">North</option>
    <option value="2">South</option>
  </select>
</div>

<div data-controller="datepicker">
  <input
    type="text"
    name="lesson[starts_on]"
    data-datepicker-target="input"
    autocomplete="off"
  />
</div>

<div data-controller="timepicker" data-timepicker-increment-value="15">
  <input
    type="text"
    name="lesson[opens_at]"
    data-timepicker-target="input"
    autocomplete="off"
  />
</div>
```

With SimpleForm, the gem writes that HTML for you:

```erb
<%= simple_form_for @lesson do |f| %>
  <%= f.input :studio_id, as: :stimulus_select, collection: Studio.all %>
  <%= f.input :starts_on, as: :datepicker %>
  <%= f.input :opens_at, as: :timepicker,
        wrapper_html: { data: { timepicker_increment_value: 15 } } %>
<% end %>
```

Every attribute under [Options](#options) goes in `wrapper_html`, as
`data: { … }`. In `input_html` it does nothing, and you get no error. Classes and
other attributes of the field go in `input_html`.

The time picker shows a saved time as it is. A form that sets
`data-timepicker-date-format-value` still has to pass a `value` in that format,
or the picker can show another time, without an error. Up to v0.4.3, a picker
in the default format needs a `value` too:
`input_html: { value: @lesson.opens_at&.strftime("%H:%M") }`.

The gem sets `data-controller` on the wrapper and replaces one you give there. If
you need a controller of your own, put it on an element around the input.

## Avatar upload

Register this one yourself, next to `registerWidgets`, and import Uppy's styles:

```js
import { AvatarUploadController } from "@propitech/stimulus-widgets";
import "@uppy/core/css/style.min.css";
import "@uppy/dashboard/css/style.min.css";
import "@uppy/image-editor/css/style.min.css";

application.register("avatar-upload", AvatarUploadController);
```

It has no SimpleForm input, so write the HTML inside your form:

```html
<div
  data-controller="avatar-upload"
  data-avatar-upload-direct-upload-url-value="/rails/active_storage/direct_uploads"
>
  <div data-avatar-upload-target="dashboard"></div>
  <input
    type="hidden"
    name="user[avatar]"
    data-avatar-upload-target="signedId"
  />
</div>
```

The photo goes to ActiveStorage when the user presses Upload in the widget, and
the hidden field then holds its `signed_id`. Without a new photo, the field is
empty. Rails deletes the saved photo when it gets that empty value, so drop it in
your action:

```ruby
attributes = user_params
attributes.delete(:avatar) if attributes[:avatar].blank?
@user.update(attributes)
```

## Options

Set these on the element that has `data-controller`:

| Attribute                                       | Default                      | What it does                                                                                       |
| ----------------------------------------------- | ---------------------------- | -------------------------------------------------------------------------------------------------- |
| `data-stimulus-select-search-enabled-value`     | `true`                       | Shows the search field                                                                             |
| `data-stimulus-select-remove-item-button-value` | `false`                      | Shows a button that removes the choice                                                             |
| `data-stimulus-select-placeholder-value`        | none                         | Text to show while nothing is chosen, see below                                                    |
| `data-datepicker-date-format-value`             | `Y-m-d`                      | Format of the date, in [flatpickr's letters](https://flatpickr.js.org/formatting/)                 |
| `data-datepicker-min-date-value`                | none                         | Earliest date, or `today`                                                                          |
| `data-datepicker-max-date-value`                | none                         | Latest date, or `today`                                                                            |
| `data-timepicker-increment-value`               | `5`                          | Minutes between two steps                                                                          |
| `data-timepicker-date-format-value`             | `H:i`                        | Format of the time, in the same letters. The popup has AM and PM unless this is `H:i`              |
| `data-avatar-upload-direct-upload-url-value`    | none                         | Where to send the photo. If you leave it out, the URL in `<meta name="direct-upload-url">` is used |
| `data-avatar-upload-allowed-file-types-value`   | `["image/png","image/jpeg"]` | File types the user can choose, as a JSON array                                                    |
| `data-avatar-upload-max-file-size-value`        | none                         | Largest file, in bytes                                                                             |

With a placeholder, a single select needs `<option value=""></option>` as its
first option. Without it, the form sends the first option while the placeholder
still shows. SimpleForm adds that empty option unless you turn off
`include_blank`.

Write the field's own value and both date limits in the picker's format. In
another format they become another date, without an error. In Rails, a `d/m/Y`
picker looks like this:

```erb
<%= f.input :starts_on, as: :datepicker,
      wrapper_html: { data: { datepicker_date_format_value: "d/m/Y",
                              datepicker_min_date_value: "01/01/2027" } },
      input_html: { value: @lesson.starts_on&.strftime("%d/%m/%Y") } %>
```

## Change the look or add to a widget

[USAGE.md](USAGE.md) shows how to:

- [change the colours](USAGE.md#change-the-colours) of the select and the pickers
- [restyle a part the variables don't reach](USAGE.md#restyle-a-part-the-variables-dont-reach)
- [set an option that has no attribute](USAGE.md#set-an-option-that-has-no-attribute)
- [extend the avatar upload](USAGE.md#extend-the-avatar-upload), with a webcam for example
- [register only some widgets, or rename them](USAGE.md#register-only-some-widgets-or-rename-them)
- [wrap another library](USAGE.md#wrap-another-library)
- [upload to ActiveStorage from your own Uppy](USAGE.md#upload-to-activestorage-from-your-own-uppy)

## Run the tests

To work on this package, run its tests in a clone of the repository:

```sh
npm ci
npx playwright install chromium
npm test

bundle install
bundle exec rspec
```

## License

[MIT](LICENSE)
