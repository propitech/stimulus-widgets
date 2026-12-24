import { test, expect } from "@playwright/test";

// These assertions encode the PRO-992 lifecycle contract for AvatarUploadController:
// Uppy's inline Dashboard mounts exactly once into the `dashboard` target (never
// onto the controller element itself), and both the Dashboard and the target's
// injected markup are gone after `turbo:before-cache` so a restore re-inits on a
// clean, empty container rather than stacking a second live Uppy.

test.beforeEach(async ({ page }) => {
  await page.goto("/");
});

test("avatar mounts one Uppy Dashboard into the target, not the controller element", async ({
  page,
}) => {
  const field = page.locator("#avatar-field");
  // Built exactly once — no connect/disconnect loop, no stacked Dashboards.
  await expect(field.locator(".uppy-Dashboard")).toHaveCount(1);
  // The Dashboard lands inside the `dashboard` target, and the controller stays
  // on the stable wrapper — the widget never reparents the controller element.
  await expect(
    field.locator("[data-avatar-upload-target='dashboard'] .uppy-Dashboard"),
  ).toHaveCount(1);
  await expect(page.locator(".uppy-Dashboard[data-controller]")).toHaveCount(0);
});

test("avatar tears the Dashboard down and clears the target on turbo:before-cache", async ({
  page,
}) => {
  await expect(page.locator("#avatar-field .uppy-Dashboard")).toHaveCount(1);

  await page.evaluate(() =>
    document.dispatchEvent(new Event("turbo:before-cache")),
  );

  // destroy() removes the Dashboard, and the base's unmountWidget override
  // empties the target so Turbo caches a clean container.
  await expect(page.locator("#avatar-field .uppy-Dashboard")).toHaveCount(0);
  const target = page.locator(
    "#avatar-field [data-avatar-upload-target='dashboard']",
  );
  await expect(target).toHaveCount(1);
  await expect(target.locator("*")).toHaveCount(0);
});

test("avatar runs a file through the vendored ActiveStorage uploader and writes the signed id", async ({
  page,
}) => {
  await page.route("**/rails/active_storage/direct_uploads", (route) =>
    route.fulfill({
      contentType: "application/json",
      body: JSON.stringify({
        signed_id: "fake-signed-id",
        filename: "avatar.png",
        content_type: "image/png",
        byte_size: 4,
        checksum: "deadbeef==",
        direct_upload: { url: "https://blob.example/put", headers: {} },
      }),
    }),
  );
  await page.route("https://blob.example/put", (route) =>
    route.fulfill({ status: 200, body: "" }),
  );

  const field = page.locator("#avatar-field");
  await field
    .locator("input.uppy-Dashboard-input:not([webkitdirectory])")
    .setInputFiles({
      name: "avatar.png",
      mimeType: "image/png",
      buffer: Buffer.from([137, 80, 78, 71]),
    });
  await field.locator(".uppy-StatusBar-actionBtn--upload").click();

  await expect(field.locator("input[name='avatar']")).toHaveValue(
    "fake-signed-id",
  );
});

test("avatar upload releases its per-upload uppy listeners once the upload settles", async ({
  page,
}) => {
  await page.route("**/rails/active_storage/direct_uploads", (route) =>
    route.fulfill({
      contentType: "application/json",
      body: JSON.stringify({
        signed_id: "fake-signed-id",
        filename: "avatar.png",
        content_type: "image/png",
        byte_size: 4,
        checksum: "deadbeef==",
        direct_upload: { url: "https://blob.example/put", headers: {} },
      }),
    }),
  );
  await page.route("https://blob.example/put", (route) =>
    route.fulfill({ status: 200, body: "" }),
  );

  // Count net listeners the vendored plugin adds per upload() call for the
  // two events it wraps in an EventManager: a leak would leave one of each
  // behind after the upload settles.
  await page.evaluate(() => {
    const field = document.querySelector("#avatar-field");
    const controller = window.stimulus.getControllerForElementAndIdentifier(
      field,
      "avatar-upload",
    );
    const uppy = controller.widget;
    const tracked = ["file-removed", "cancel-all"];
    window.__netListeners = { "file-removed": 0, "cancel-all": 0 };
    const originalOn = uppy.on.bind(uppy);
    const originalOff = uppy.off.bind(uppy);
    uppy.on = (event, fn) => {
      if (tracked.includes(event)) window.__netListeners[event] += 1;
      return originalOn(event, fn);
    };
    uppy.off = (event, fn) => {
      if (tracked.includes(event)) window.__netListeners[event] -= 1;
      return originalOff(event, fn);
    };
  });

  const field = page.locator("#avatar-field");
  await field
    .locator("input.uppy-Dashboard-input:not([webkitdirectory])")
    .setInputFiles({
      name: "avatar.png",
      mimeType: "image/png",
      buffer: Buffer.from([137, 80, 78, 71]),
    });
  await field.locator(".uppy-StatusBar-actionBtn--upload").click();
  await expect(field.locator("input[name='avatar']")).toHaveValue(
    "fake-signed-id",
  );

  const remaining = await page.evaluate(() => window.__netListeners);
  expect(remaining).toEqual({ "file-removed": 0, "cancel-all": 0 });
});

// The uploader's stall timer and cancel handling, driven by Playwright's page
// clock. Each example holds both requests and answers them when it chooses, so
// none waits out the 30 s timeout. A fulfilled route reports no upload progress.
test.describe("avatar upload stall timer and cancel", () => {
  const stalled = ["upload-error", "Upload stalled for 30 seconds"];
  let creates;
  let puts;

  const events = (page) => page.evaluate(() => window.__events);
  const signedIdInput = (page) =>
    page.locator("#avatar-field input[name='avatar']");
  const netListeners = (page) => page.evaluate(() => window.__netListeners);
  const cancelAll = (page) => page.evaluate(() => window.__uppy.cancelAll());
  const removeFile = (page) =>
    page.evaluate(() =>
      window.__uppy.removeFile(window.__uppy.getFiles()[0].id),
    );
  const statusButton = (page, name) =>
    page.locator(`#avatar-field .uppy-StatusBar-actionBtn--${name}`);

  const answerCreate = (route, signedId) =>
    route.fulfill({
      contentType: "application/json",
      body: JSON.stringify({
        signed_id: signedId,
        filename: "avatar.png",
        content_type: "image/png",
        byte_size: 4,
        checksum: "deadbeef==",
        direct_upload: { url: "https://blob.example/put", headers: {} },
      }),
    });

  const settled = (page, urlPart, count) =>
    expect
      .poll(() =>
        page.evaluate(
          (part) => window.__settled.filter((url) => url.includes(part)).length,
          urlPart,
        ),
      )
      .toBe(count);

  // Answers a held file PUT with a 200 and waits for the uploader to handle it.
  async function storeFile(page, attempt = 0) {
    await expect.poll(() => puts.length).toBe(attempt + 1);
    await puts[attempt].fulfill({ status: 200, body: "" });
    await settled(page, "blob.example", attempt + 1);
  }

  // Reports progress as the file is sent, which the fulfilled route does not.
  const reportProgressOnSend = (page) =>
    page.evaluate(() => {
      const { prototype } = window.XMLHttpRequest;
      const send = prototype.send;
      prototype.send = function (body) {
        send.call(this, body);
        if (body instanceof Blob) {
          this.upload.dispatchEvent(
            new window.ProgressEvent("progress", {
              lengthComputable: true,
              loaded: body.size,
              total: body.size,
            }),
          );
        }
      };
    });

  // Keeps the request that sends the file, to report its progress later.
  const keepFileRequest = (page) =>
    page.evaluate(() => {
      const { prototype } = window.XMLHttpRequest;
      const send = prototype.send;
      prototype.send = function (body) {
        if (body instanceof Blob) window.__fileRequest = this;
        send.call(this, body);
      };
    });

  const reportProgress = (page) =>
    page.evaluate(() =>
      window.__fileRequest.upload.dispatchEvent(
        new window.ProgressEvent("progress", {
          lengthComputable: true,
          loaded: 4,
          total: 4,
        }),
      ),
    );

  // Chooses a file and starts its upload.
  async function startUpload(page) {
    await page
      .locator(
        "#avatar-field input.uppy-Dashboard-input:not([webkitdirectory])",
      )
      .setInputFiles({
        name: "avatar.png",
        mimeType: "image/png",
        buffer: Buffer.from([137, 80, 78, 71]),
      });
    await statusButton(page, "upload").click();
  }

  test.beforeEach(async ({ page }) => {
    await page.clock.install();
    await page.goto("/");

    creates = [];
    puts = [];
    await page.route("**/rails/active_storage/direct_uploads", (route) => {
      creates.push(route);
    });
    await page.route("https://blob.example/put", (route) => {
      puts.push(route);
    });

    await page.evaluate(() => {
      const field = document.querySelector("#avatar-field");
      const controller = window.stimulus.getControllerForElementAndIdentifier(
        field,
        "avatar-upload",
      );
      const uppy = controller.widget;
      window.__uppy = uppy;

      window.__events = [];
      uppy.on("upload-error", (_file, error) =>
        window.__events.push(["upload-error", error.message ?? error]),
      );
      uppy.on("upload-success", (_file, blob) =>
        window.__events.push(["upload-success", blob.signed_id]),
      );
      uppy.on("upload-progress", () =>
        window.__events.push(["upload-progress"]),
      );

      const tracked = ["file-removed", "cancel-all"];
      window.__netListeners = { "file-removed": 0, "cancel-all": 0 };
      const originalOn = uppy.on.bind(uppy);
      const originalOff = uppy.off.bind(uppy);
      uppy.on = (event, fn) => {
        if (tracked.includes(event)) window.__netListeners[event] += 1;
        return originalOn(event, fn);
      };
      uppy.off = (event, fn) => {
        if (tracked.includes(event)) window.__netListeners[event] -= 1;
        return originalOff(event, fn);
      };

      // `loadend` follows `load`, so a url listed here has been handled by
      // ActiveStorage's own listener.
      window.__settled = [];
      const { prototype } = window.XMLHttpRequest;
      const send = prototype.send;
      prototype.send = function (body) {
        this.addEventListener("loadend", () =>
          window.__settled.push(this.responseURL),
        );
        send.call(this, body);
      };
    });

    await startUpload(page);
    await expect.poll(() => creates.length).toBe(1);
  });

  test("fails once when direct_uploads is never answered", async ({ page }) => {
    await page.clock.fastForward(30_000);
    await page.clock.fastForward(60_000);

    expect(await events(page)).toEqual([stalled]);
    const remaining = await page.evaluate(() => window.__netListeners);
    expect(remaining).toEqual({ "file-removed": 0, "cancel-all": 0 });
  });

  test("ignores a success that arrives after the stall", async ({ page }) => {
    await reportProgressOnSend(page);
    await page.clock.fastForward(30_000);
    await answerCreate(creates[0], "late-signed-id");
    await storeFile(page);

    expect(await events(page)).toEqual([stalled]);
    await expect(signedIdInput(page)).toHaveValue("");
  });

  test("ignores a failure that arrives after the stall", async ({ page }) => {
    await page.clock.fastForward(30_000);
    await creates[0].fulfill({ status: 500 });
    await settled(page, "direct_uploads", 1);

    expect(await events(page)).toEqual([stalled]);
  });

  test("does not fail a file removed before the timeout", async ({ page }) => {
    expect(await netListeners(page)).toEqual({
      "file-removed": 1,
      "cancel-all": 1,
    });
    await removeFile(page);
    expect(await netListeners(page)).toEqual({
      "file-removed": 0,
      "cancel-all": 0,
    });
    await page.clock.fastForward(30_000);

    expect(await events(page)).toEqual([]);
  });

  test("releases its listeners on cancel-all with no answer", async ({
    page,
  }) => {
    expect(await netListeners(page)).toEqual({
      "file-removed": 1,
      "cancel-all": 1,
    });
    // The event alone, so the `file-removed` listener cannot do the release.
    await page.evaluate(() => window.__uppy.emit("cancel-all"));

    expect(await netListeners(page)).toEqual({
      "file-removed": 0,
      "cancel-all": 0,
    });
  });

  test("reports nothing for a file removed before direct_uploads answers", async ({
    page,
  }) => {
    await reportProgressOnSend(page);
    await cancelAll(page);
    await answerCreate(creates[0], "late-signed-id");
    await expect.poll(() => puts.length).toBe(1);
    await page.clock.fastForward(120_000);
    await storeFile(page);

    expect(await events(page)).toEqual([]);
    await expect(signedIdInput(page)).toHaveValue("");
  });

  test("reports no failure for a removed file", async ({ page }) => {
    await removeFile(page);
    await creates[0].fulfill({ status: 500 });
    await settled(page, "direct_uploads", 1);

    expect(await events(page)).toEqual([]);
  });

  test("reports nothing for an upload cancelled while the file is sent", async ({
    page,
  }) => {
    await keepFileRequest(page);
    await answerCreate(creates[0], "fake-signed-id");
    await expect.poll(() => puts.length).toBe(1);
    await cancelAll(page);
    await reportProgress(page);
    await page.clock.fastForward(120_000);
    await storeFile(page);

    expect(await events(page)).toEqual([]);
    await expect(signedIdInput(page)).toHaveValue("");
  });

  test("takes only the second attempt's success after cancel-all", async ({
    page,
  }) => {
    // The same File again, so both attempts have the same file id.
    const ids = await page.evaluate(() => {
      const uppy = window.__uppy;
      const [{ id, name, type, data }] = uppy.getFiles();
      uppy.cancelAll();
      return [id, uppy.addFile({ name, type, data })];
    });
    expect(ids[1]).toBe(ids[0]);
    await statusButton(page, "upload").click();
    await expect.poll(() => creates.length).toBe(2);

    await answerCreate(creates[0], "first-signed-id");
    await storeFile(page, 0);
    await answerCreate(creates[1], "second-signed-id");
    await storeFile(page, 1);

    expect(await events(page)).toEqual([
      ["upload-success", "second-signed-id"],
    ]);
    await expect(signedIdInput(page)).toHaveValue("second-signed-id");
  });

  test("takes only the retry's success after a stall", async ({ page }) => {
    await page.clock.fastForward(30_000);
    await statusButton(page, "retry").click();
    await expect.poll(() => creates.length).toBe(2);

    await answerCreate(creates[0], "first-signed-id");
    await storeFile(page, 0);
    await answerCreate(creates[1], "second-signed-id");
    await storeFile(page, 1);

    expect(await events(page)).toEqual([
      stalled,
      ["upload-success", "second-signed-id"],
    ]);
    await expect(signedIdInput(page)).toHaveValue("second-signed-id");
  });

  test("succeeds when direct_uploads answers just before the timeout", async ({
    page,
  }) => {
    await page.clock.fastForward(25_000);
    await answerCreate(creates[0], "fake-signed-id");
    await expect.poll(() => puts.length).toBe(1);
    // The file sits with no progress, as one waiting for a free connection does.
    await page.clock.fastForward(60_000);
    await storeFile(page);
    // A finished upload leaves no wait running.
    await page.clock.fastForward(120_000);

    expect(await events(page)).toEqual([["upload-success", "fake-signed-id"]]);
    await expect(signedIdInput(page)).toHaveValue("fake-signed-id");
  });

  test("fails once when the file request never reports progress", async ({
    page,
  }) => {
    const timedOut = ["upload-error", "Upload stalled for 120 seconds"];
    // Paused, so only the advances below move the clock towards the limit.
    await page.clock.pauseAt(await page.evaluate(() => Date.now() + 5_000));
    await answerCreate(creates[0], "late-signed-id");
    await expect.poll(() => puts.length).toBe(1);

    await page.clock.fastForward(119_000);
    expect(await events(page)).toEqual([]);
    await page.clock.fastForward(1_000);
    expect(await events(page)).toEqual([timedOut]);
    await storeFile(page);

    expect(await events(page)).toEqual([timedOut]);
    await expect(signedIdInput(page)).toHaveValue("");
  });

  test("succeeds when the first progress comes after the stall limit", async ({
    page,
  }) => {
    await keepFileRequest(page);
    await answerCreate(creates[0], "fake-signed-id");
    await expect.poll(() => puts.length).toBe(1);
    await page.clock.fastForward(100_000);
    await reportProgress(page);
    await page.clock.fastForward(25_000);
    await storeFile(page);

    expect(await events(page)).toEqual([
      ["upload-progress"],
      ["upload-success", "fake-signed-id"],
    ]);
    await expect(signedIdInput(page)).toHaveValue("fake-signed-id");
  });

  test("does not fail a file removed while it waits for progress", async ({
    page,
  }) => {
    await answerCreate(creates[0], "fake-signed-id");
    await expect.poll(() => puts.length).toBe(1);
    await removeFile(page);
    await page.clock.fastForward(120_000);

    expect(await events(page)).toEqual([]);
  });

  test("sets no first progress limit when firstProgressTimeout is 0", async ({
    page,
  }) => {
    await page.evaluate(() => {
      const plugin = window.__uppy.getPlugin("ActiveStorageUpload");
      plugin.opts.firstProgressTimeout = 0;
    });
    await answerCreate(creates[0], "fake-signed-id");
    await expect.poll(() => puts.length).toBe(1);
    await page.clock.fastForward(600_000);

    expect(await events(page)).toEqual([]);
  });

  test("fails an upload that stalls while the file is sent", async ({
    page,
  }) => {
    await reportProgressOnSend(page);
    await answerCreate(creates[0], "fake-signed-id");
    await expect.poll(() => puts.length).toBe(1);
    await page.clock.fastForward(30_000);
    await storeFile(page);

    expect(await events(page)).toEqual([["upload-progress"], stalled]);
    await expect(signedIdInput(page)).toHaveValue("");
  });

  test("sets no stall timer when the timeout is 0", async ({ page }) => {
    // The first upload started under the default timeout, so start another.
    await page.evaluate(() => {
      const uppy = window.__uppy;
      uppy.removeFile(uppy.getFiles()[0].id);
      uppy.getPlugin("ActiveStorageUpload").opts.timeout = 0;
    });
    await startUpload(page);
    await expect.poll(() => creates.length).toBe(2);
    await page.clock.fastForward(60_000);

    expect(await events(page)).toEqual([]);

    // The first progress ends the longer wait with no stall timer to replace it.
    await keepFileRequest(page);
    await answerCreate(creates[1], "fake-signed-id");
    await expect.poll(() => puts.length).toBe(1);
    await reportProgress(page);
    await page.clock.fastForward(180_000);

    expect(await events(page)).toEqual([["upload-progress"]]);
  });

  test("empties the field when the uploaded photo is removed", async ({
    page,
  }) => {
    await answerCreate(creates[0], "fake-signed-id");
    await storeFile(page);
    await expect(signedIdInput(page)).toHaveValue("fake-signed-id");

    await removeFile(page);

    await expect(signedIdInput(page)).toHaveValue("");
  });

  test("keeps the field empty when a second photo is cancelled", async ({
    page,
  }) => {
    await answerCreate(creates[0], "first-signed-id");
    await storeFile(page);
    await removeFile(page);
    await startUpload(page);
    await expect.poll(() => creates.length).toBe(2);

    await cancelAll(page);
    await answerCreate(creates[1], "second-signed-id");
    await storeFile(page, 1);

    await expect(signedIdInput(page)).toHaveValue("");
  });

  test("takes the id of a second photo uploaded after a removal", async ({
    page,
  }) => {
    await answerCreate(creates[0], "first-signed-id");
    await storeFile(page);
    await removeFile(page);
    await startUpload(page);
    await expect.poll(() => creates.length).toBe(2);

    await answerCreate(creates[1], "second-signed-id");
    await storeFile(page, 1);

    await expect(signedIdInput(page)).toHaveValue("second-signed-id");
  });

  test("keeps a rendered value when an unanswered photo is removed", async ({
    page,
  }) => {
    await signedIdInput(page).evaluate((input) => {
      input.value = "rendered-signed-id";
    });

    await removeFile(page);

    await expect(signedIdInput(page)).toHaveValue("rendered-signed-id");
  });

  test("empties the field on turbo:before-cache after an upload", async ({
    page,
  }) => {
    await answerCreate(creates[0], "fake-signed-id");
    await storeFile(page);
    await expect(signedIdInput(page)).toHaveValue("fake-signed-id");

    await page.evaluate(() =>
      document.dispatchEvent(new Event("turbo:before-cache")),
    );

    await expect(signedIdInput(page)).toHaveValue("");
  });

  test("keeps another value when the uploaded photo is removed", async ({
    page,
  }) => {
    await answerCreate(creates[0], "fake-signed-id");
    await storeFile(page);
    await expect(signedIdInput(page)).toHaveValue("fake-signed-id");
    await signedIdInput(page).evaluate((input) => {
      input.value = "other-signed-id";
    });

    await removeFile(page);

    await expect(signedIdInput(page)).toHaveValue("other-signed-id");
  });
});

test("avatar upload releases its per-upload uppy listeners on a failed upload too", async ({
  page,
}) => {
  await page.route("**/rails/active_storage/direct_uploads", (route) =>
    route.fulfill({
      contentType: "application/json",
      body: JSON.stringify({
        signed_id: "fake-signed-id",
        filename: "avatar.png",
        content_type: "image/png",
        byte_size: 4,
        checksum: "deadbeef==",
        direct_upload: { url: "https://blob.example/put", headers: {} },
      }),
    }),
  );
  await page.route("https://blob.example/put", (route) =>
    route.fulfill({ status: 500, body: "" }),
  );

  // Same net-listener count as the success-path test, but on the blob PUT
  // rejecting: the plugin's promise.finally must release the two listeners
  // on the error arm too, not only when upload() resolves.
  await page.evaluate(() => {
    const field = document.querySelector("#avatar-field");
    const controller = window.stimulus.getControllerForElementAndIdentifier(
      field,
      "avatar-upload",
    );
    const uppy = controller.widget;
    const tracked = ["file-removed", "cancel-all"];
    window.__netListeners = { "file-removed": 0, "cancel-all": 0 };
    window.__uploadErrored = false;
    const originalOn = uppy.on.bind(uppy);
    const originalOff = uppy.off.bind(uppy);
    uppy.on = (event, fn) => {
      if (tracked.includes(event)) window.__netListeners[event] += 1;
      return originalOn(event, fn);
    };
    uppy.off = (event, fn) => {
      if (tracked.includes(event)) window.__netListeners[event] -= 1;
      return originalOff(event, fn);
    };
    uppy.on("upload-error", () => {
      window.__uploadErrored = true;
    });
  });

  const field = page.locator("#avatar-field");
  await field
    .locator("input.uppy-Dashboard-input:not([webkitdirectory])")
    .setInputFiles({
      name: "avatar.png",
      mimeType: "image/png",
      buffer: Buffer.from([137, 80, 78, 71]),
    });
  await field.locator(".uppy-StatusBar-actionBtn--upload").click();
  await expect
    .poll(() => page.evaluate(() => window.__uploadErrored))
    .toBe(true);

  const remaining = await page.evaluate(() => window.__netListeners);
  expect(remaining).toEqual({ "file-removed": 0, "cancel-all": 0 });
});
