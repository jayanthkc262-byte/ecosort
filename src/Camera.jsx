import { locate } from "./engine.mjs";
import {
  sampleQuality,
  change,
  matchTracks,
  cropRect,
  sampleDelay,
  placeRegion,
  describeItems,
} from "./scanner.mjs";
import { cap, percent, category } from "./core.mjs";
const { useState: state, useEffect: effect, useRef: ref } = React;
function surface(w, h) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return c;
}
function take(element, limit = 1600) {
  const w = element.videoWidth || element.naturalWidth || element.width;
  const h = element.videoHeight || element.naturalHeight || element.height;
  const ratio = Math.min(1, limit / Math.max(w, h));
  const snap = surface(Math.round(w * ratio), Math.round(h * ratio));
  const ctx = snap.getContext("2d");
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, snap.width, snap.height);
  ctx.drawImage(element, 0, 0, snap.width, snap.height);
  return snap;
}
function pixels(element, side) {
  const c = surface(side, side),
    g = c.getContext("2d", { willReadFrequently: true });
  g.drawImage(element, 0, 0, side, side);
  return g.getImageData(0, 0, side, side).data;
}
function crop(frame, box) {
  if (!box) return frame;
  const [x, y, w, h] = cropRect(box, frame.width, frame.height);
  // Reduce distortion when the square material encoder sees a very narrow crop.
  const z = surface(
    Math.max(32, w, Math.round(h * 0.55)),
    Math.max(32, h, Math.round(w * 0.55)),
  );
  const g = z.getContext("2d");
  g.fillStyle = "#fff";
  g.fillRect(0, 0, z.width, z.height);
  g.drawImage(
    frame,
    x,
    y,
    w,
    h,
    Math.floor((z.width - w) / 2),
    Math.floor((z.height - h) / 2),
    w,
    h,
  );
  return z;
}
function jpeg(c) {
  return new Promise((resolve, reject) =>
    c.toBlob(
      (b) => (b ? resolve(b) : reject(Error("Could not capture this frame."))),
      "image/jpeg",
      0.95,
    ),
  );
}
const shortName = (r) =>
  r
    ? r.confirmed
      ? cap(r.confirmed)
      : r.suggestion
        ? cap(r.suggestion) + "?"
        : r.decision === "pending"
          ? "Review"
          : cap(category(r))
    : "";
export default function Camera({
  scene,
  busy,
  scan,
  clear,
  choose,
  current,
  history,
  Icon,
  upload,
  paused,
}) {
  const video = ref(),
    container = ref(),
    still = ref(),
    input = ref(),
    tracks = ref([]),
    serial = ref(0),
    generation = ref(0),
    stream = ref(),
    recent = ref(null),
    previous = ref(),
    working = ref(false),
    winner = ref(),
    photo = ref(),
    mediaUrl = ref(""),
    lastSeen = ref(0);
  const [active, activeSet] = state(false),
    [waiting, wait] = state(false),
    [log, save] = state(scene && history),
    [auto, automatic] = state(!scene),
    [items, display] = state([]),
    [message, say] = state(""),
    [wide, expand] = state(false),
    [frozen, freeze] = state(false),
    [loading, loadingSet] = state(false),
    [ratio, resize] = state(16 / 10),
    [devices, listDevices] = state([]),
    [capabilities, caps] = state({}),
    [torch, light] = state(false),
    [zoom, magnify] = state(1),
    [videoFile, clip] = state(false),
    [device, select] = state(""),
    [focus, focusSet] = state(""),
    [chosen, selectItem] = state(null),
    [fileLoaded, setFileLoaded] = state(false),
    [ready, setReady] = state(false);
  const latest = ref(),
    origin = ref(),
    sampleScene = ref(false);
  const [drawing, draw] = state(false),
    [rect, mark] = state(null);
  function cancelDraw() {
    origin.current = null;
    mark(null);
    draw(false);
  }
  function point(e) {
    const r = e.currentTarget.getBoundingClientRect();
    const unit = (x) => Math.min(1, Math.max(0, x));
    return {
      x: unit((e.clientX - r.left) / r.width),
      y: unit((e.clientY - r.top) / r.height),
    };
  }
  function move(e) {
    const start = origin.current;
    if (!start || start.id !== e.pointerId) return;
    const end = point(e);
    mark({
      x: Math.min(start.x, end.x),
      y: Math.min(start.y, end.y),
      w: Math.abs(start.x - end.x),
      h: Math.abs(start.y - end.y),
    });
  }
  function scanRegion() {
    if (!rect || !photo.current || blocked) return;
    const box = { ...rect, id: ++serial.current, manual: true, hits: 1 };
    cancelDraw();
    setItems(placeRegion(tracks.current, box));
    useFrame([box]);
  }
  async function example() {
    const token = generation.current;
    loadingSet(true);
    try {
      const response = await fetch("examples/bottles.jpg");
      if (!response.ok) throw Error();
      const file = await response.blob();
      if (generation.current === token) {
        loadingSet(false);
        await open(
          new File([file], "bottles.jpg", { type: "image/jpeg" }),
          true,
        );
      }
    } catch {
      if (generation.current === token) {
        loadingSet(false);
        say("Example unavailable. Choose a photo to continue.");
      }
    }
  }
  latest.current = {
    busy,
    auto,
    log,
    paused,
    scan,
    clear,
    choose,
    active,
    frozen,
    videoFile,
  };
  function setItems(a) {
    tracks.current = a;
    display([...a]);
  }
  function reset() {
    cancelDraw();
    sampleScene.current = false;
    generation.current++;
    previous.current = null;
    winner.current = null;
    recent.current = null;
    photo.current = null;
    lastSeen.current = 0;
    setItems([]);
    selectItem(null);
    clear();
    freeze(false);
    loadingSet(false);
    say("");
  }
  function release() {
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
    if (video.current) {
      video.current.pause();
      video.current.srcObject = null;
    }
    if (mediaUrl.current) {
      URL.revokeObjectURL(mediaUrl.current);
      mediaUrl.current = "";
    }
  }
  function stop() {
    release();
    reset();
    activeSet(false);
    wait(false);
    clip(false);
    caps({});
    light(false);
    setFileLoaded(false);
    focusSet("");
    expand(false);
  }
  async function start(id) {
    stop();
    const token = generation.current;
    wait(true);
    say("Opening camera…");
    try {
      if (!navigator.mediaDevices?.getUserMedia)
        throw Error("Camera unavailable");
      const s = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: {
          ...(id
            ? { deviceId: { exact: id } }
            : { facingMode: { ideal: "environment" } }),
          width: { ideal: 1600 },
          height: { ideal: 1000 },
        },
      });
      if (token !== generation.current) {
        s.getTracks().forEach((t) => t.stop());
        return;
      }
      stream.current = s;
      const v = video.current;
      v.removeAttribute("src");
      v.srcObject = s;
      await v.play();
      if (token !== generation.current) return;
      const track = s.getVideoTracks()[0],
        c = track.getCapabilities?.() || {},
        settings = track.getSettings?.() || {};
      track.onended = () => {
        if (stream.current === s) {
          stop();
          say("Camera disconnected. Reconnect it or choose another camera.");
        }
      };
      caps(c);
      select(settings.deviceId || "");
      magnify(settings.zoom || c.zoom?.min || 1);
      focusSet(settings.focusMode || "");
      activeSet(true);
      wait(false);
      say("Centre your item in the frame.");
      const devices = await navigator.mediaDevices
        .enumerateDevices?.()
        .catch(() => []);
      if (token === generation.current)
        listDevices((devices || []).filter((d) => d.kind === "videoinput"));
    } catch (e) {
      if (token !== generation.current) return;
      stop();
      say(
        e.name === "NotAllowedError"
          ? "Camera access is blocked. Allow access in your browser or choose a photo."
          : e.name === "NotReadableError"
            ? "Camera in use. Close other camera apps and retry."
            : "No camera available. Connect a camera or choose a photo.",
      );
    }
  }
  async function configure(key, value, update) {
    const track = stream.current?.getVideoTracks()[0];
    if (!track) return;
    try {
      await track.applyConstraints({ advanced: [{ [key]: value }] });
      if (stream.current?.getVideoTracks()[0] !== track) return;
      const actual = track.getSettings()[key];
      if (actual !== undefined && actual !== value && key !== "zoom")
        throw Error("unsupported");
      update(actual ?? value);
    } catch {
      say("This camera could not apply that setting.");
    }
  }
  effect(() => {
    let mounted = true;
    locate(null)
      .then(() => {
        if (mounted) setReady(true);
      })
      .catch(() => {
        if (mounted)
          say("Item detector unavailable. You can still scan a single photo.");
      });
    if (!scene) start();
    const visibility = () => {
      if (document.hidden) {
        if (!scene) {
          stop();
          say("Camera paused while this tab was hidden.");
        } else video.current?.pause();
      }
    };
    const key = (e) => {
      if (e.key === "Escape") {
        cancelDraw();
        expand(false);
      }
    };
    document.addEventListener("visibilitychange", visibility);
    document.addEventListener("keydown", key);
    return () => {
      mounted = false;
      generation.current++;
      release();
      document.removeEventListener("visibilitychange", visibility);
      document.removeEventListener("keydown", key);
    };
  }, []);
  effect(() => {
    if (!wide) return;
    const old = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = old;
    };
  }, [wide]);
  effect(() => {
    if (!current) return;
    for (const t of tracks.current)
      if (t.record?.id === current.id && t.record !== current) {
        t.record = current;
        display([...tracks.current]);
      }
  }, [current]);
  function put(frame) {
    const c = still.current;
    c.width = frame.width;
    c.height = frame.height;
    c.getContext("2d").drawImage(frame, 0, 0);
    photo.current = frame;
    resize(frame.width / frame.height);
  }
  async function find(frame, token) {
    let boxes = await locate(pixels(frame, 320));
    if (token !== generation.current) return [];
    boxes = boxes.map((box) => ({
      ...box,
      sig: sampleQuality(pixels(crop(frame, box), 16), 16).signature,
    }));
    const a = matchTracks(tracks.current, boxes, () => ++serial.current).sort(
      (a, b) => a.x - b.x || a.y - b.y,
    );
    setItems(a);
    return a;
  }
  async function analyse(
    frame,
    chosenBoxes,
    token,
    manual = false,
    full = false,
    stillUpload = false,
  ) {
    if (token !== generation.current || latest.current.paused) return;
    const jobs = full ? [null] : chosenBoxes;
    if (!jobs.length) return;
    const files = await Promise.all(jobs.map((box) => jpeg(crop(frame, box))));
    if (
      token !== generation.current ||
      latest.current.paused ||
      (!manual && !latest.current.auto)
    )
      return;
    const rows = await latest.current.scan(
      files,
      !sampleScene.current &&
        (scene && (stillUpload || !videoFile) ? history : latest.current.log),
      () => token === generation.current,
    );
    if (token !== generation.current || !rows?.length) return;
    const labels = [];
    jobs.forEach((q, i) => {
      if (!rows[i]) return;
      if (q) q.record = rows[i];
      labels.push(shortName(rows[i]));
    });
    if (full) {
      setItems([]);
      selectItem(null);
    } else {
      setItems(tracks.current);
      selectItem(jobs[0]?.id);
    }
    if (rows[0]) latest.current.choose(rows[0]);
    if (labels.length)
      say(describeItems(labels) + (manual ? "" : " · Move to another item"));
  }
  async function tick() {
    const v = video.current,
      live = latest.current;
    if (
      !v?.videoWidth ||
      v.readyState < 2 ||
      live.busy ||
      live.paused ||
      live.frozen ||
      !live.active ||
      !live.auto ||
      working.current ||
      document.hidden ||
      v.paused
    )
      return;
    const token = generation.current;
    working.current = true;
    try {
      const q = sampleQuality(pixels(v, 96));
      const movement = change(previous.current, q.signature);
      previous.current = q.signature;
      if (q.issue) {
        if (tracks.current.length || recent.current) {
          setItems([]);
          latest.current.clear();
        }
        winner.current = null;
        recent.current = null;
        say(q.issue);
        return;
      }
      if (movement > 13 && !live.videoFile) {
        winner.current = null;
        if (change(recent.current, q.signature) > 36) {
          setItems([]);
          latest.current.clear();
          recent.current = null;
        }
        say("Hold steady…");
        return;
      }
      if (
        change(recent.current, q.signature) < 10 &&
        performance.now() - lastSeen.current < 2600
      )
        return;
      const f = take(v, 1100);
      if (
        live.videoFile ||
        !winner.current ||
        winner.current.quality < q.sharpness
      )
        winner.current = { frame: f, quality: q.sharpness };
      const a = await find(f, token);
      if (
        token !== generation.current ||
        !latest.current.auto ||
        latest.current.paused
      )
        return;
      if (!a.length) {
        latest.current.clear();
        recent.current = null;
        winner.current = null;
        say("No item located. Move closer or capture a photo.");
        return;
      }
      const fresh = a.filter(
        (q) => !q.record && (q.hits >= 2 || live.videoFile),
      );
      if (fresh.length) {
        const best = a.some((x) => x.hits === 1)
          ? f
          : winner.current?.frame || f;
        await analyse(best, fresh, token);
        if (token !== generation.current) return;
        winner.current = null;
      } else if (a.some((q) => !q.record)) {
        say("Checking the item…");
        return;
      } else {
        say("Same scene · Waiting for a different item");
        winner.current = null;
      }
      if (a.every((q) => q.record)) {
        recent.current = q.signature;
        lastSeen.current = performance.now();
      }
    } catch {
      if (token === generation.current) {
        automatic(false);
        say("Auto scan paused. Capture a photo or try again.");
      }
    } finally {
      working.current = false;
    }
  }
  effect(() => {
    if (!auto || !active || frozen || paused) return;
    let ended = false,
      timer;
    async function loop() {
      const t = performance.now();
      await tick();
      if (!ended) timer = setTimeout(loop, sampleDelay(performance.now() - t));
    }
    timer = setTimeout(loop, 70);
    return () => {
      ended = true;
      clearTimeout(timer);
    };
  }, [auto, active, frozen, paused]);
  function capture() {
    const v = video.current;
    if (!v?.videoWidth || v.readyState < 2) {
      say("Wait for a visible video frame.");
      return;
    }
    hold(take(v));
  }
  async function hold(frame, isFile = false) {
    const prior = tracks.current;
    generation.current++;
    const token = generation.current;
    if (videoFile) video.current.pause();
    cancelDraw();
    freeze(true);
    loadingSet(true);
    clear();
    selectItem(null);
    put(frame);
    setItems([]);
    say("Locating items…");
    if (!isFile)
      tracks.current = prior
        .filter((t) => !t.manual)
        .map(({ record, ...box }) => box);
    const q = sampleQuality(pixels(frame, 96));
    try {
      const a = await find(frame, token);
      if (token !== generation.current) return;
      if (q.issue) {
        say(q.issue + ". Take a clearer photo if possible.");
        return;
      }
      if (!a.length) {
        say("No objects located. Select an area or scan the full frame.");
        return;
      }
      if (isFile) {
        await analyse(frame, a, token, true, false, true);
        return;
      }
      say(
        a.length +
          " item" +
          (a.length === 1 ? "" : "s") +
          " located. Check the photo before scanning.",
      );
    } catch {
      if (token === generation.current)
        say(
          "Item detection unavailable. Use the whole photo to scan one item.",
        );
    } finally {
      if (token === generation.current) loadingSet(false);
    }
  }
  async function useFrame(boxes, full = false) {
    if (loading || busy) return;
    const token = generation.current;
    loadingSet(true);
    try {
      await analyse(photo.current, boxes, token, true, full);
    } catch {
      if (token === generation.current)
        say("Could not scan this frame. Please retry.");
    } finally {
      if (token === generation.current) loadingSet(false);
    }
  }
  async function open(file, demo = false) {
    if (!file || busy) return;
    stop();
    const token = generation.current;
    if (file.type.startsWith("video/")) {
      if (file.size > 250 * 1024 * 1024) {
        say("Choose a video under 250 MB.");
        return;
      }
      const v = video.current;
      clip(true);
      automatic(true);
      setFileLoaded(true);
      save(false);
      mediaUrl.current = URL.createObjectURL(file);
      v.src = mediaUrl.current;
      say("Press play to analyse this clip. Pause to capture one frame.");
      return;
    }
    if (
      !["image/jpeg", "image/webp", "image/png"].includes(file.type) ||
      file.size > 8388608
    ) {
      say("Choose a JPG, PNG or WebP up to 8 MB.");
      return;
    }
    try {
      const { validateHeader } = await import("./engine/classifier.mjs");
      validateHeader(await file.arrayBuffer());
      const image = await createImageBitmap(file);
      if (token !== generation.current) {
        image.close();
        return;
      }
      if (
        image.width * image.height > 16000000 ||
        Math.min(image.width, image.height) < 32
      ) {
        image.close();
        say("Use a photo between 32 px and 16 MP.");
        return;
      }
      const f = take(image, 2000);
      image.close();
      sampleScene.current = demo;
      setFileLoaded(true);
      await hold(f, true);
    } catch (err) {
      if (token === generation.current)
        say(
          err.message === "size"
            ? "Use a photo between 32 px and 16 MP."
            : "Could not read that photo. Choose a still JPG, PNG or WebP.",
        );
    }
  }
  const stillOnly = scene && !videoFile;
  function resume() {
    const v = video.current;
    reset();
    if (v?.videoWidth) resize(v.videoWidth / v.videoHeight);
    if (videoFile) v.play().catch(() => say("Press play to resume."));
  }
  const validArea = !!(
    rect &&
    photo.current &&
    rect.w * photo.current.width >= 32 &&
    rect.h * photo.current.height >= 32
  );
  const aspect = Math.max(0.76, Math.min(2, ratio));
  const blocked = loading || busy;
  const remaining = items.filter((box) => !box.record);
  const scanned = !!items.length && !remaining.length;
  function pick(box) {
    if (box.record) {
      selectItem(box.id);
      choose(box.record);
      return;
    }
    if (frozen) useFrame([box]);
  }
  return (
    <div className={"camera lens" + (wide ? " cinema" : "")} ref={container}>
      <div
        className={"viewfinder" + (scene && !fileLoaded ? " placeholder" : "")}
        style={{ aspectRatio: aspect, "--image-ratio": ratio }}
        onDragOver={(e) => {
          if (scene) e.preventDefault();
        }}
        onDrop={(e) => {
          if (scene) {
            e.preventDefault();
            open(e.dataTransfer.files[0]);
          }
        }}
      >
        <div
          className="optics"
          style={{
            width: Math.min(1, ratio / aspect) * 100 + "%",
            height: Math.min(1, aspect / ratio) * 100 + "%",
          }}
        >
          <video
            ref={video}
            muted
            playsInline
            controls={videoFile && !frozen}
            hidden={frozen || (!active && !videoFile)}
            onLoadedMetadata={(e) => {
              const v = e.currentTarget;
              if (v.videoWidth) {
                resize(v.videoWidth / v.videoHeight);
                activeSet(true);
              }
            }}
            onError={() => {
              if (mediaUrl.current) {
                stop();
                say("Unsupported video. Try an MP4 or WebM file.");
              }
            }}
          />
          <canvas ref={still} hidden={!frozen} aria-label="Captured photo" />
          {drawing ? (
            <div
              className="drawArea"
              aria-label="Draw a rectangle around one item"
              onPointerDown={(e) => {
                if (!e.isPrimary || e.button !== 0) return;
                e.currentTarget.setPointerCapture(e.pointerId);
                origin.current = { ...point(e), id: e.pointerId };
                mark(null);
              }}
              onPointerMove={move}
              onPointerUp={(e) => {
                if (origin.current?.id === e.pointerId) {
                  move(e);
                  origin.current = null;
                }
              }}
              onPointerCancel={() => {
                origin.current = null;
                mark(null);
              }}
            >
              {rect && (
                <div
                  className="selection"
                  style={{
                    left: rect.x * 100 + "%",
                    top: rect.y * 100 + "%",
                    width: rect.w * 100 + "%",
                    height: rect.h * 100 + "%",
                  }}
                />
              )}
            </div>
          ) : (
            items.map((box, i) => (
              <button
                key={box.id}
                className={
                  "outlineBox" +
                  (box.manual ? " userBox" : "") +
                  (videoFile && !frozen ? " clipBox" : "") +
                  (chosen === box.id ? " selectedBox" : "") +
                  (box.record?.decision === "pending" ? " checkBox" : "")
                }
                style={{
                  left: box.x * 100 + "%",
                  top: box.y * 100 + "%",
                  width: box.w * 100 + "%",
                  height: box.h * 100 + "%",
                }}
                onClick={() => pick(box)}
                disabled={blocked || (!frozen && !box.record)}
                aria-label={"Item " + (i + 1) + " " + shortName(box.record)}
              >
                <span>
                  {i + 1}
                  {box.record && box.w > 0.32
                    ? " · " + shortName(box.record)
                    : ""}
                </span>
              </button>
            ))
          )}
        </div>
        {scene && !fileLoaded ? (
          <button className="sceneDrop" onClick={() => input.current.click()}>
            <Icon n="ScanSearch" s={40} />
            <b>Find items in a scene</b>
            <span>Choose a photo or video with several items.</span>
          </button>
        ) : !active && !frozen && !videoFile ? (
          <div className="noLens">
            <Icon
              n={waiting ? "LoaderCircle" : "CameraOff"}
              s={38}
              className={waiting ? "spin" : ""}
            />
            <b>{waiting ? "Opening camera" : "Camera off"}</b>
          </div>
        ) : (
          <>
            <span className="lensMode">
              <i />
              {frozen ? "Still" : videoFile ? "Video" : auto ? "Auto" : "Live"}
            </span>
            <div className="lensTools" hidden={drawing}>
              {capabilities.torch && !frozen && (
                <button
                  title="Flashlight"
                  aria-label="Flashlight"
                  aria-pressed={torch}
                  onClick={() => configure("torch", !torch, light)}
                >
                  <Icon n={torch ? "FlashlightOff" : "Flashlight"} />
                </button>
              )}
              <button
                title={wide ? "Exit full screen" : "Full screen"}
                aria-label={wide ? "Exit full screen" : "Full screen"}
                onClick={() => expand(!wide)}
              >
                <Icon n={wide ? "Minimize2" : "Maximize2"} />
              </button>
            </div>
          </>
        )}
      </div>
      <div className="lensNote" role="status">
        <i className={ready ? "isReady" : ""} />
        <span>
          {drawing
            ? rect && !validArea
              ? "Select a larger area, at least 32 pixels each way."
              : "Drag around one item, then choose Scan area."
            : message ||
              (ready ? "Detector ready" : "Preparing item detector…")}
        </span>
      </div>
      {!drawing && items.length > 0 && (
        <div className="objectList">
          {items.map((box, i) => (
            <button
              key={box.id}
              disabled={blocked || (!frozen && !box.record)}
              aria-pressed={chosen === box.id}
              onClick={() => pick(box)}
            >
              <b>{i + 1}</b>
              {shortName(box.record) || "Scan item"}
              {box.record &&
                box.record.label !== "unknown" &&
                !box.record.confirmed && (
                  <small>{percent(box.record.score)}</small>
                )}
            </button>
          ))}
        </div>
      )}
      {drawing ? (
        <div className="lensActions">
          <button className="outline" onClick={cancelDraw}>
            Cancel
          </button>
          <button
            className="primary"
            disabled={!validArea || blocked}
            onClick={scanRegion}
          >
            <Icon n="ScanLine" />
            Scan area
          </button>
        </div>
      ) : (
        <div className="lensActions">
          {frozen ? (
            <>
              {!stillOnly && (
                <button className="outline" disabled={busy} onClick={resume}>
                  <Icon n="RotateCcw" />
                  {videoFile ? "Resume" : "Retake"}
                </button>
              )}
              {!scanned && (
                <button
                  className="primary"
                  disabled={blocked}
                  onClick={() => useFrame(remaining, !items.length)}
                >
                  <Icon
                    n={blocked ? "LoaderCircle" : "ScanLine"}
                    className={blocked ? "spin" : ""}
                  />
                  {blocked
                    ? "Checking…"
                    : remaining.length < items.length
                      ? "Scan remaining " + remaining.length
                      : items.length > 1
                        ? "Scan all " + items.length
                        : stillOnly
                          ? "Scan again"
                          : "Use photo"}
                </button>
              )}
              <button
                className="outline"
                disabled={blocked}
                onClick={() => draw(true)}
              >
                <Icon n="Focus" />
                Select area
              </button>
              {items.length > 0 && (
                <button
                  className="textBtn"
                  disabled={blocked}
                  onClick={() => useFrame([], true)}
                >
                  Scan full frame
                </button>
              )}
            </>
          ) : (
            <>
              {!scene && (
                <button
                  className="primary"
                  disabled={waiting || busy}
                  onClick={() => (active ? capture() : start())}
                >
                  <Icon n={active ? "Aperture" : "Camera"} />
                  {active ? "Capture" : "Start camera"}
                </button>
              )}
              {videoFile && (
                <button
                  className="primary"
                  disabled={busy || !active}
                  onClick={capture}
                >
                  <Icon n="Aperture" />
                  Capture
                </button>
              )}
              {!scene && !active && !waiting && (
                <button className="outline" onClick={upload}>
                  Choose photo
                </button>
              )}
              {active && !scene && devices.length > 1 && (
                <button
                  className="outline"
                  title="Switch camera"
                  aria-label="Switch camera"
                  onClick={() =>
                    start(
                      devices[
                        (devices.findIndex((d) => d.deviceId === device) + 1) %
                          devices.length
                      ].deviceId,
                    )
                  }
                >
                  <Icon n="SwitchCamera" />
                </button>
              )}
            </>
          )}
          {(active || waiting) && (
            <button className="outline" onClick={stop}>
              <Icon n="CircleStop" />
              Stop
            </button>
          )}
          {scene && (
            <>
              <input
                type="file"
                ref={input}
                hidden
                accept="image/jpeg,image/png,image/webp,video/*"
                onChange={(e) => {
                  open(e.target.files[0]);
                  e.target.value = "";
                }}
              />
              <button
                className={fileLoaded && !scanned ? "outline" : "primary"}
                disabled={blocked}
                onClick={() => input.current.click()}
              >
                <Icon n="Upload" />
                {fileLoaded ? "Change file" : "Photo or video"}
              </button>
            </>
          )}
          {scene && !fileLoaded && (
            <button className="outline" disabled={blocked} onClick={example}>
              Try sample scene
            </button>
          )}
        </div>
      )}
      {sampleScene.current && (
        <small className="lensSmall">
          Example from the tuning set · Excluded from history
        </small>
      )}
      {!frozen &&
        active &&
        !scene &&
        (devices.length > 1 ||
          capabilities.zoom ||
          capabilities.focusMode?.includes("continuous")) && (
          <details className="hardware">
            <summary>Camera settings</summary>
            {devices.length > 1 && (
              <label>
                Lens
                <select value={device} onChange={(e) => start(e.target.value)}>
                  {devices.map((d, i) => (
                    <option key={d.deviceId} value={d.deviceId}>
                      {d.label || "Camera " + (i + 1)}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {capabilities.zoom?.max > capabilities.zoom?.min && (
              <label>
                Zoom
                <input
                  type="range"
                  min={capabilities.zoom.min}
                  max={capabilities.zoom.max}
                  step={capabilities.zoom.step || 0.1}
                  value={zoom}
                  onChange={(e) => configure("zoom", +e.target.value, magnify)}
                />
                {zoom.toFixed(1)}×
              </label>
            )}
            {capabilities.focusMode?.includes("continuous") && (
              <button
                className="textBtn"
                onClick={() => configure("focusMode", "continuous", focusSet)}
              >
                {focus === "continuous"
                  ? "Autofocus active"
                  : "Enable autofocus"}
              </button>
            )}
          </details>
        )}
      {!stillOnly && (
        <div className="scanOpts">
          {!frozen && (
            <label>
              <input
                type="checkbox"
                checked={auto}
                onChange={(e) => {
                  automatic(e.target.checked);
                  recent.current = null;
                  winner.current = null;
                  if (!e.target.checked) {
                    generation.current++;
                    setItems([]);
                    say("Ready for manual capture.");
                  }
                }}
              />
              Auto scan
            </label>
          )}
          <label>
            <input
              type="checkbox"
              checked={log}
              onChange={(e) => {
                save(e.target.checked);
                if (e.target.checked && !frozen) {
                  recent.current = null;
                  setItems([]);
                }
              }}
            />
            {videoFile
              ? "Save video results to history"
              : "Save camera results to history"}
          </label>
        </div>
      )}
      {scene && (
        <small className="lensSmall">
          Up to 8 boxes per frame. Review overlaps and missed items
          individually.{" "}
          {videoFile
            ? "Video playback is sampled."
            : "Photos up to 8 MB · Video up to 250 MB"}
        </small>
      )}
    </div>
  );
}
