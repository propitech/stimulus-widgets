// Vendored from @excid3/uppy-activestorage-upload, commit
// c660fda179c9fde1ff7926293c967069b55bf662 (MIT license; see the
// src/vendor/active_storage_upload.js section of LICENSE for the upstream
// copyright notice). Departures from that commit: the import below moved
// from `@uppy/utils` to `@uppy/core/utils` (Uppy 6); the stall-timeout
// message is built directly instead of through `this.i18n()`, which
// BasePlugin never assigns here; the `limit` option wraps a queue through
// `RateLimitedQueue#wrapPromiseFunction` instead of using the queue
// instance as the limiter function; log lines take their id from
// `file.id` instead of a minted one; the `upload-cancel` listener is
// dropped, since core 6 never emits that event (per-file cancellation goes
// through `removeFile`, which the `file-removed` listener already covers);
// and both the success- and error-path file-state writes are dropped, since
// core's own `upload-success` and `upload-error` listeners overwrite them
// (with the blob, and with `undefined`, respectively) before anything can
// read them. One further departure: the per-upload `file-removed` and
// `cancel-all` listeners are registered and torn down through an
// `EventManager` scoped to each `upload()` call, instead of accumulating on
// `this.uppy` for the plugin's lifetime. The last one: the stall timer also
// starts when the upload starts, so an unanswered `direct_uploads` request
// fails; the answer replaces that wait with a longer one
// (`firstProgressTimeout`), which the first progress event ends. A removed
// or cancelled upload settles at once, and what arrives after a timeout or
// cancel is ignored.
import { BasePlugin, EventManager } from "@uppy/core";
import { RateLimitedQueue } from "@uppy/core/utils";
import { DirectUpload } from "@rails/activestorage";

export default class ActiveStorageUpload extends BasePlugin {
  constructor(uppy, opts) {
    super(uppy, opts);

    this.id = opts.id || "ActiveStorageUpload";
    this.title = opts.title || "ActiveStorageUpload";
    this.type = "uploader";

    const defaultOptions = {
      limit: 0,
      timeout: 30 * 1000,
      firstProgressTimeout: 120 * 1000,
      directUploadUrl: null,
    };

    this.opts = Object.assign({}, defaultOptions, opts);

    // Simultaneous upload limiting is shared across all uploads with this plugin.
    if (typeof this.opts.limit === "number" && this.opts.limit !== 0) {
      const queue = new RateLimitedQueue(this.opts.limit);
      this.limitUploads = (fn) => queue.wrapPromiseFunction(fn);
    } else {
      this.limitUploads = (fn) => fn;
    }

    this.handleUpload = this.handleUpload.bind(this);
  }

  install() {
    const { capabilities } = this.uppy.getState();
    this.individualCancellationBackup = capabilities.individualCancellation;
    this.uppy.setState({
      capabilities: {
        ...capabilities,
        individualCancellation: false,
      },
    });

    this.uppy.addUploader(this.handleUpload);
  }

  uninstall() {
    const { capabilities } = this.uppy.getState();
    this.uppy.setState({
      capabilities: {
        ...capabilities,
        individualCancellation: this.individualCancellationBackup,
      },
    });

    this.uppy.removeUploader(this.handleUpload);
  }

  handleUpload(fileIDs) {
    if (fileIDs.length === 0) {
      this.uppy.log("[ActiveStorage] No files to upload!");
      return Promise.resolve();
    }

    this.uppy.log("[ActiveStorage] Uploading...");
    const files = fileIDs.map((fileID) => this.uppy.getFile(fileID));

    return this.uploadFiles(files).then(() => null);
  }

  upload(file, current, total) {
    this.uppy.log(`uploading ${current} of ${total}`);

    const eventManager = new EventManager(this.uppy);

    const promise = new Promise((resolve, reject) => {
      // Set by a timeout or a cancel: whatever arrives later is ignored.
      let finished = false;
      const timer = this.createProgressTimeout(this.opts.timeout, (error) => {
        finished = true;
        timer.done();
        this.uppy.emit("upload-error", file, error);
        reject(error);
      });

      const directHandlers = {
        directUploadWillStoreFileWithXHR: null,
        directUploadDidProgress: null,
      };
      directHandlers.directUploadDidProgress = (ev) => {
        if (finished) return;

        this.uppy.log(
          `[XHRUpload] ${file.id} progress: ${ev.loaded} / ${ev.total}`,
        );
        timer.progress();

        if (ev.lengthComputable) {
          this.uppy.emit("upload-progress", file, {
            uploader: this,
            bytesUploaded: ev.loaded,
            bytesTotal: ev.total,
          });
        }
      };
      directHandlers.directUploadWillStoreFileWithXHR = (request) => {
        // `direct_uploads` answered. The file may still wait for a free
        // connection, so its first progress event gets the longer limit.
        timer.wait(this.opts.firstProgressTimeout);
        request.upload.addEventListener("progress", (event) =>
          directHandlers.directUploadDidProgress(event),
        );
      };

      const { data, meta } = file;

      if (!data.name && meta.name) {
        data.name = meta.name;
      }

      const upload = new DirectUpload(
        data,
        this.opts.directUploadUrl,
        directHandlers,
      );

      // Times the `direct_uploads` request, which reports no progress.
      timer.progress();

      upload.create((error, blob) => {
        if (finished) return;

        this.uppy.log(`[XHRUpload] ${file.id} finished`);
        timer.done();

        if (error) {
          this.uppy.emit("upload-error", file, error);
          return reject(error);
        } else {
          this.uppy.emit("upload-success", file, blob);

          return resolve(file);
        }
      });

      // A cancel is not a failure, so the promise resolves.
      const cancel = () => {
        finished = true;
        timer.done();
        upload.abort && upload.abort();
        resolve();
      };

      eventManager.on("file-removed", (removedFile) => {
        if (removedFile.id === file.id) cancel();
      });

      eventManager.on("cancel-all", cancel);
    });

    return promise.finally(() => eventManager.remove());
  }

  uploadFiles(files) {
    const actions = files.map((file, i) => {
      const current = parseInt(i, 10) + 1;
      const total = files.length;

      if (file.error) {
        return () => Promise.reject(new Error(file.error));
      } else {
        this.uppy.emit("upload-start", [file]);
        return this.upload.bind(this, file, current, total);
      }
    });

    const promises = actions.map((action) => {
      const limitedAction = this.limitUploads(action);
      return limitedAction();
    });

    return Promise.allSettled(promises);
  }

  // Aborts an upload request once it has made no progress for `timeout` ms.
  // Create with `timer = createProgressTimeout(10000, onTimeout)`, call
  // `timer.progress()` on any progress, and `timer.done()` once the upload
  // completes. `timer.wait(limit)` replaces the running wait with one of
  // `limit` ms, which the next progress ends. A limit of 0 sets no wait.
  createProgressTimeout(timeout, timeoutHandler) {
    const uppy = this.uppy;
    let isDone = false;

    function onTimedOut(limit) {
      uppy.log("[XHRUpload] timed out");
      const error = new Error(
        `Upload stalled for ${Math.ceil(limit / 1000)} seconds`,
      );
      timeoutHandler(error);
    }

    let aliveTimer = null;
    function wait(limit) {
      // Some browsers fire another progress event when the upload is
      // cancelled, and `direct_uploads` may answer after a cancel, so set
      // no wait after the timer was told to stop.
      if (isDone) return;

      clear();
      if (limit > 0) aliveTimer = setTimeout(() => onTimedOut(limit), limit);
    }

    function progress() {
      wait(timeout);
    }

    function clear() {
      if (aliveTimer) {
        clearTimeout(aliveTimer);
        aliveTimer = null;
      }
    }

    function done() {
      uppy.log("[XHRUpload] timer done");
      clear();
      isDone = true;
    }

    return {
      progress,
      wait,
      done,
    };
  }
}
