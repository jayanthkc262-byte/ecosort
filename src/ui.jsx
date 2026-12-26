import Camera from "./Camera.jsx";
import { local, api, read, write, warm, classify } from "./engine.mjs";
import {
  labels,
  materials,
  samples,
  originals,
  photo,
  sampleLabel,
  percent,
  cap,
  sorted,
  category,
  stats,
  distribution,
  toCSV,
  advice,
  reasons,
  reply,
} from "./core.mjs";
import icons from "./icons.json";
const { useState: state, useEffect: effect, useRef: ref } = React;
const kaLabels = {
  cardboard: "ರಟ್ಟು",
  glass: "ಗಾಜು",
  metal: "ಲೋಹ",
  paper: "ಕಾಗದ",
  plastic: "ಪ್ಲಾಸ್ಟಿಕ್",
  trash: "ಇತರೆ ತ್ಯಾಜ್ಯ",
  battery: "ಬ್ಯಾಟರಿ",
  footwear: "ಪಾದರಕ್ಷೆ",
  electronics: "ಎಲೆಕ್ಟ್ರಾನಿಕ್ಸ್",
  unknown: "ಅಪರಿಚಿತ",
  pending: "ಪರಿಶೀಲನೆ ಬೇಕು",
  accepted: "ಸ್ವೀಕೃತ",
  reviewed: "ಪರಿಶೀಲಿಸಲಾಗಿದೆ",
};
let kn = read("kn", false);
const t = (a, b) => (kn ? b : a),
  label = (k) => (kn && kaLabels[k] ? kaLabels[k] : cap(k));
const knAdvice = {
  electronics: "ಎಲೆಕ್ಟ್ರಾನಿಕ್ ತ್ಯಾಜ್ಯ ಸಂಗ್ರಹ ಕೇಂದ್ರವನ್ನು ಸಂಪರ್ಕಿಸಿ.",
  battery: "ಬ್ಯಾಟರಿ ಸಂಗ್ರಹ ಕೇಂದ್ರವನ್ನು ಸಂಪರ್ಕಿಸಿ.",
  footwear: "ಮರುಬಳಕೆಗೆ ಯೋಗ್ಯವಾದ ಪಾದರಕ್ಷೆಗಳನ್ನು ಪ್ರತ್ಯೇಕಿಸಿ.",
  food: "ಆಹಾರ ತ್ಯಾಜ್ಯವನ್ನು ಬೇರ್ಪಡಿಸಿ.",
  textile: "ಬಟ್ಟೆಗಳನ್ನು ಒಣಗಿಸಿ ಪ್ರತ್ಯೇಕಿಸಿ.",
  vegetation: "ಸಸ್ಯ ತ್ಯಾಜ್ಯವನ್ನು ಬೇರ್ಪಡಿಸಿ.",
  plastic: "ಪಾತ್ರೆ ಖಾಲಿ ಮಾಡಿ ತೊಳೆದು ಒಣಗಿಸಿ. ಸ್ಥಳೀಯ ನಿಯಮಗಳನ್ನು ಪರಿಶೀಲಿಸಿ.",
  cardboard: "ಒಣ ಪೆಟ್ಟಿಗೆಗಳನ್ನು ಚಪ್ಪಟೆ ಮಾಡಿ. ಎಣ್ಣೆಯಾದ ಭಾಗವನ್ನು ಬೇರ್ಪಡಿಸಿ.",
  metal: "ಡಬ್ಬಿ ಖಾಲಿ ಮಾಡಿ ತೊಳೆಯಿರಿ. ವಿದ್ಯುನ್ಮಾನ ತ್ಯಾಜ್ಯವನ್ನು ಪ್ರತ್ಯೇಕಿಸಿ.",
  glass: "ಬಾಟಲಿಗಳನ್ನು ಖಾಲಿ ಮಾಡಿ ತೊಳೆಯಿರಿ. ಒಡೆದ ಗಾಜನ್ನು ಪ್ರತ್ಯೇಕಿಸಿ.",
  paper: "ಕಾಗದವನ್ನು ಒಣಗಿಸಿ. ಪ್ಲಾಸ್ಟಿಕ್ ಕವರ್ ತೆಗೆಯಿರಿ.",
  trash: "ಮರುಬಳಕೆ ಮಾಡಬಹುದಾದ ವಸ್ತುಗಳನ್ನು ಬೇರ್ಪಡಿಸಿ.",
  unknown: "ಉತ್ತಮ ಬೆಳಕಿನಲ್ಲಿ ಒಂದೇ ವಸ್ತುವಿನ ಫೋಟೋ ತೆಗೆದುಕೊಳ್ಳಿ.",
};
const tips = (k) => (kn ? knAdvice[k] : advice[k]);
const nav = [
  ["studio", "ScanLine", "Studio", "ಸ್ಕ್ಯಾನ್"],
  ["analytics", "ChartNoAxesCombined", "Analytics", "ವಿಶ್ಲೇಷಣೆ"],
  ["history", "History", "History", "ಇತಿಹಾಸ"],
  ["review", "ListChecks", "Review", "ಪರಿಶೀಲನೆ"],
  ["model", "Cpu", "Model", "ಮಾದರಿ"],
];
const tags = {
  upload: "Upload",
  batch: "Batch",
  camera: "Camera",
  scene: "Scene",
  sample: "Sample",
};
const errorText = (e) =>
  ({
    invalid: t(
      "Choose a readable JPG, PNG or WebP still image.",
      "JPG, PNG ಅಥವಾ WebP ಫೋಟೋ ಆರಿಸಿ.",
    ),
    size: "Use an image between 32 px and 16 MP, up to 16,384 px on each side.",
    big: t("Choose a photo up to 8 MB.", "8 MB ಒಳಗಿನ ಫೋಟೋ ಆರಿಸಿ."),
  })[e.message] ||
  e.message ||
  "Unable to scan. Try again.";
function I({ n, s = 19, ...props }) {
  return (
    <svg
      width={s}
      height={s}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.85"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...props}
    >
      {icons[n]?.map(([tag, attrs], i) =>
        React.createElement(tag, { ...attrs, key: i }),
      )}
    </svg>
  );
}
function IconButton({ n, title, onClick, cls = "", ...rest }) {
  return (
    <button
      type="button"
      title={title}
      aria-label={title}
      className={"icon " + cls}
      onClick={onClick}
      {...rest}
    >
      <I n={n} s={20} />
    </button>
  );
}
function Status({ r }) {
  return (
    <span className={"pill " + r.decision}>
      <I n={r.decision === "pending" ? "CircleAlert" : "CircleCheck"} s={15} />
      {label(r.decision)}
    </span>
  );
}
function Modal({ title, children, onClose, wide = false }) {
  const node = ref();
  effect(() => {
    const d = node.current;
    d.showModal();
    return () => d.close();
  }, []);
  return (
    <dialog
      ref={node}
      aria-label={title}
      className={wide ? "wide" : ""}
      onCancel={onClose}
      onClick={(e) => {
        if (e.target === node.current) onClose();
      }}
    >
      <article>
        <div className="between">
          <h2>{title}</h2>
          <IconButton n="X" title="Close" onClick={onClose} />
        </div>
        {children}
      </article>
    </dialog>
  );
}
function Results({ r, busy, review, correct, selectedCrop, enlarge }) {
  const [all, setAll] = state(false);
  if (!r)
    return (
      <section className="panel wait center" aria-live="polite">
        <I
          n={busy ? "LoaderCircle" : "ScanLine"}
          s={44}
          className={busy ? "spin" : ""}
        />
        <h2>
          {busy
            ? t("Analysing image…", "ವಿಶ್ಲೇಷಿಸಲಾಗುತ್ತಿದೆ…")
            : t("Ready to scan", "ಸ್ಕ್ಯಾನ್ ಮಾಡಲು ಸಿದ್ಧವಾಗಿದೆ")}
        </h2>
        <p>
          {busy
            ? "Loading the model on this device."
            : "Add one item to see material scores and disposal guidance."}
        </p>
      </section>
    );
  const k = category(r),
    ranked = sorted(r.scores);
  const reviewNeeded = r.decision === "pending",
    p = r.score;
  return (
    <section className="panel result" aria-live="polite">
      <div className="between resultTop">
        <h2>
          <I n="ScanLine" s={21} />
          {t("Recognition result", "ಮುನ್ಸೂಚನೆ")}
        </h2>
        <Status r={r} />
      </div>
      {selectedCrop && (
        <button
          className="cropPreview"
          aria-label="Enlarge selected item"
          onClick={enlarge}
        >
          <img src={selectedCrop} alt="Current scan" />
          <span>
            <I n="Maximize2" s={15} /> Inspect crop
          </span>
        </button>
      )}
      <div className="between mainResult">
        <div>
          <span className="eyebrow">
            {t(
              r.confirmed
                ? "Reviewed material"
                : r.suggestion
                  ? "Suggested material"
                  : "Detected material",
              r.confirmed ? "ಪರಿಶೀಲಿಸಿದ ವಸ್ತು" : "ಗುರುತಿಸಿದ ವಸ್ತು",
            )}
          </span>
          <h3>{label(r.confirmed || r.suggestion || k)}</h3>
          {r.confirmed && r.confirmed !== r.label ? (
            <span className="type">Model predicted {label(r.label)}</span>
          ) : (
            <span
              className={
                "type " +
                (!labels.includes(k) || k === "trash" ? "neutral" : "")
              }
            >
              <I
                n={
                  !labels.includes(k)
                    ? "CircleHelp"
                    : k === "trash"
                      ? "Trash2"
                      : "Recycle"
                }
                s={18}
              />
              {!labels.includes(k)
                ? "Check local rules"
                : k === "trash"
                  ? t("Residual waste", "ಇತರೆ ತ್ಯಾಜ್ಯ")
                  : t("Potentially recyclable", "ಮರುಬಳಕೆ ಸಾಧ್ಯ")}
            </span>
          )}
        </div>
        {r.suggestion ? (
          <div className="reviewIcon">
            <I n="ShieldQuestion" s={41} />
          </div>
        ) : (
          <div className={"gauge " + (reviewNeeded ? "warn" : "")}>
            <svg viewBox="0 0 110 110" aria-hidden="true">
              <circle cx="55" cy="55" r="49" />
              <circle
                cx="55"
                cy="55"
                r="49"
                pathLength="100"
                strokeDasharray={100 * p + " 100"}
              />
            </svg>
            <b>{percent(p)}</b>
            <small>
              {r.label === "unknown" || (r.confirmed && r.confirmed !== r.label)
                ? "Top score"
                : t("Confidence", "ವಿಶ್ವಾಸ")}
            </small>
          </div>
        )}
      </div>
      {r.suggestion && !r.confirmed && (
        <p className="reviewInfo">
          A separate check flagged a possible {cap(r.suggestion).toLowerCase()}{" "}
          item. Inspect it before confirming. The six standard scores do not
          cover this category.
        </p>
      )}
      {ranked.length > 0 && !r.suggestion && (
        <div className="ranking">
          <div className="between">
            <h4>
              {all
                ? t("All predictions", "ಎಲ್ಲಾ ಅಂಕಗಳು")
                : t("Top predictions", "ಅತ್ಯುತ್ತಮ ಅಂಕಗಳು")}
            </h4>
            <button className="textBtn" onClick={() => setAll(!all)}>
              {all ? t("Show less", "ಕಡಿಮೆ") : t("View all", "ಎಲ್ಲಾ ನೋಡಿ")}
              <I
                n="ChevronDown"
                s={15}
                style={{ transform: all ? "rotate(180deg)" : "" }}
              />
            </button>
          </div>
          {ranked.slice(0, all ? 6 : 3).map(([m, v], i) => (
            <div key={m} className="rank">
              <span>{label(m)}</span>
              <div className="bar">
                <i className={"b" + i} style={{ width: 100 * v + "%" }} />
              </div>
              <b>{percent(v)}</b>
            </div>
          ))}
        </div>
      )}
      <div className={"advice " + (reviewNeeded ? "caution" : "")}>
        <I n={reviewNeeded ? "CircleAlert" : "Leaf"} s={22} />
        <div>
          <h4>
            {reviewNeeded
              ? r.suggestion
                ? "Possible " + label(r.suggestion).toLowerCase()
                : t("Check this result", "ಫಲಿತಾಂಶ ಪರಿಶೀಲಿಸಿ")
              : t("Disposal guidance", "ವಿಲೇವಾರಿ ಸಲಹೆ")}
          </h4>
          <p>
            {reviewNeeded
              ? r.suggestion
                ? "Secondary model suggestion. Verify before sorting. " +
                  tips(r.suggestion)
                : kn
                  ? "ಮತ್ತೆ ಫೋಟೋ ತೆಗೆದುಕೊಳ್ಳಿ ಅಥವಾ ಫಲಿತಾಂಶ ಪರಿಶೀಲಿಸಿ."
                  : reasons[r.reason] || reasons.low
              : tips(k)}
          </p>
          {reviewNeeded && k !== "unknown" && (
            <p>If confirmed, {tips(k).replace(/^./, (c) => c.toLowerCase())}</p>
          )}
        </div>
      </div>
      <div className="feedback between">
        {r.confirmed ? (
          <b>
            <I n="Check" s={17} />
            {r.saved ? "Review saved" : "Reviewed for this session"}
          </b>
        ) : (
          <>
            <span>{t("Is this correct?", "ಇದು ಸರಿಯೇ?")}</span>
            <div className="row">
              <button
                className="outline compact"
                disabled={busy}
                onClick={() => review(r, r.suggestion || r.label)}
              >
                <I n="Check" s={17} />
                {t("Confirm", "ಸರಿ")}
              </button>
              <button
                className="outline compact"
                disabled={busy}
                onClick={() => correct(r)}
              >
                <I n="PencilLine" s={16} />
                {t("Correct", "ತಿದ್ದು")}
              </button>
            </div>
          </>
        )}
      </div>
    </section>
  );
}
function Samples({ choose, selected, disabled }) {
  return (
    <div className="sampleLine">
      <b>{t("Try a sample", "ಮಾದರಿ ಆರಿಸಿ")}</b>
      <div className="thumbs">
        {samples.map((k) => (
          <button
            title={"Scan " + cap(sampleLabel[k]) + " sample"}
            aria-label={"Scan " + cap(sampleLabel[k]) + " sample"}
            key={k}
            className={"thumb " + (k === selected ? "selected" : "")}
            disabled={disabled}
            onClick={() => choose(k)}
          >
            <img src={photo(k)} alt="" />
          </button>
        ))}
      </div>
    </div>
  );
}
class GuideBoundary extends React.Component {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? (
      <>
        <p>
          Close and reopen the guide to retry. Here is the material advice for
          your current scan.
        </p>
        <p>{tips(this.props.material)}</p>
      </>
    ) : (
      this.props.children
    );
  }
}
function Assistant({ r }) {
  const [q, setQ] = state(""),
    [messages, add] = state([]);
  const bottom = ref();
  effect(() => {
    const box = bottom.current?.parentElement;
    if (box) box.scrollTop = box.scrollHeight;
  }, [messages]);
  function ask(value) {
    if (!value.trim()) return;
    add((old) => [...old, [value.trim(), reply(value, r)]]);
    setQ("");
  }
  return (
    <>
      <p>Knowledge-based guide · English</p>
      <div className="chat">
        <p>
          Ask about {r ? cap(category(r)).toLowerCase() : "your scan"},
          recycling or how to review a result.
        </p>
        {messages.map(([a, b], i) => (
          <div key={i}>
            <b>{a}</b>
            <p>{b}</p>
          </div>
        ))}
        <div ref={bottom} />
      </div>
      <div className="suggestions">
        {[
          "Why this prediction?",
          "How do I dispose of this item?",
          "Common mistakes",
          "Why review?",
          "Hazardous items",
        ].map((s) => (
          <button key={s} onClick={() => ask(s)}>
            {s}
          </button>
        ))}
      </div>
      <form
        className="row ask"
        onSubmit={(e) => {
          e.preventDefault();
          ask(q);
        }}
      >
        <input
          maxLength="400"
          value={q}
          placeholder="Ask a recycling question"
          aria-label="Ask a recycling question"
          onChange={(e) => setQ(e.target.value)}
        />
        <button aria-label="Send" className="primary">
          <I n="Send" />
        </button>
      </form>
      <a
        href="https://www.epa.gov/recycle/how-do-i-recycle-common-recyclables"
        target="_blank"
        rel="noreferrer"
      >
        General recycling reference
      </a>
      <p>Check local collection rules before disposal.</p>
    </>
  );
}
const json = (data, method = "POST") => ({
  method,
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(data),
});
function Brand() {
  return (
    <div className="brand">
      <img src="mark.svg" width="38" height="38" alt="" />
      EcoSort
    </div>
  );
}
function Access({ enter, controls }) {
  const [create, setCreate] = state(false),
    [show, setShow] = state(false),
    [loading, setLoading] = state(false),
    [error, setError] = state("");
  async function submit(e) {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      let data = Object.fromEntries(new FormData(e.target));
      if (create && data.password !== data.again)
        throw Error("Passwords do not match.");
      const { username } = await api(
        create ? "register" : "login",
        json({ username: data.username, password: data.password }),
      );
      enter(username);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }
  return (
    <main className="login">
      <section className="splash">
        <Brand />
        <div className="slogan">
          <div className="kicker">
            <span />
            {t("AI MATERIAL RECOGNITION", "ತ್ಯಾಜ್ಯ ಗುರುತಿಸುವಿಕೆ")}
          </div>
          <h1>
            {t("Sort smarter.", "ಜಾಣ್ಮೆಯಿಂದ ವಿಂಗಡಿಸಿ.")}
            <br />
            <em>{t("Waste less.", "ತ್ಯಾಜ್ಯ ಕಡಿಮೆ ಮಾಡಿ.")}</em>
          </h1>
          <p>
            {t(
              "Identify materials, check how to recycle them and track every scan in one place.",
              "ವಸ್ತುವನ್ನು ಗುರುತಿಸಿ ಮತ್ತು ಮರುಬಳಕೆಯ ವಿಧಾನ ತಿಳಿಯಿರಿ.",
            )}
          </p>
        </div>
      </section>
      <section className="access">
        <div className="loginOptions">{controls}</div>
        <form onSubmit={submit}>
          <h2>
            {create
              ? t("Create account", "ಖಾತೆ ತೆರೆಯಿರಿ")
              : t("Welcome back", "ಮತ್ತೆ ಸ್ವಾಗತ")}
          </h2>
          <p>
            {create
              ? t(
                  "Set up a private workspace for your scans.",
                  "ನಿಮ್ಮ ಸ್ಕ್ಯಾನ್‌ಗಳಿಗೆ ಖಾತೆ ತೆರೆಯಿರಿ.",
                )
              : t(
                  "Sign in to your EcoSort workspace.",
                  "ನಿಮ್ಮ EcoSort ಖಾತೆಗೆ ಪ್ರವೇಶಿಸಿ.",
                )}
          </p>
          <label htmlFor="username">{t("Username", "ಬಳಕೆದಾರರ ಹೆಸರು")}</label>
          <div className="field">
            <I n="UserRound" s={20} />
            <input
              required
              id="username"
              name="username"
              placeholder={t("Enter your username", "ಹೆಸರು ನಮೂದಿಸಿ")}
              autoComplete="username"
              pattern="[A-Za-z0-9_]{3,32}"
              title="3–32 letters, numbers or underscores"
              maxLength="32"
              autoCapitalize="none"
            />
          </div>
          <label htmlFor="password">{t("Password", "ಗುಪ್ತಪದ")}</label>
          <div className="field">
            <I n="Lock" s={19} />
            <input
              type={show ? "text" : "password"}
              id="password"
              name="password"
              required
              placeholder={
                create
                  ? "At least 10 characters"
                  : t("Enter your password", "ಗುಪ್ತಪದ ನಮೂದಿಸಿ")
              }
              minLength="10"
              maxLength="128"
              autoComplete={create ? "new-password" : "current-password"}
            />
            <IconButton
              n={show ? "EyeOff" : "Eye"}
              title={show ? "Hide password" : "Show password"}
              onClick={() => setShow(!show)}
            />
          </div>
          {create && (
            <>
              <label htmlFor="again">
                {t("Confirm password", "ಗುಪ್ತಪದ ದೃಢೀಕರಿಸಿ")}
              </label>
              <div className="field">
                <I n="Lock" />
                <input
                  type={show ? "text" : "password"}
                  name="again"
                  id="again"
                  required
                  placeholder="Repeat your password"
                  autoComplete="new-password"
                />
              </div>
              <small>
                Use 3–32 letters, digits or underscores for your username. Save
                your password as there is no email recovery.
              </small>
            </>
          )}
          {error && (
            <p role="alert" className="error">
              {error}
            </p>
          )}
          <button className="primary sign" disabled={loading}>
            {loading ? (
              <I n="LoaderCircle" className="spin" />
            ) : create ? (
              t("Create account", "ಖಾತೆ ತೆರೆಯಿರಿ")
            ) : (
              t("Sign in", "ಪ್ರವೇಶಿಸಿ")
            )}
          </button>
          <div className="divider">{t("or", "ಅಥವಾ")}</div>
          <button
            type="button"
            className="outline guest"
            disabled={loading}
            onClick={() => enter("")}
          >
            <I n="ScanLine" s={20} />
            {t("Continue as guest", "ಅತಿಥಿಯಾಗಿ ಮುಂದುವರಿಸಿ")}
          </button>
          <div className="switcher">
            {create
              ? t("Already have an account?", "ಈಗಾಗಲೇ ಖಾತೆ ಇದೆಯೇ?")
              : t("New to EcoSort?", "ಹೊಸಬರೇ?")}{" "}
            <button
              className="textBtn"
              type="button"
              onClick={() => {
                setError("");
                setCreate(!create);
              }}
            >
              {create
                ? t("Sign in", "ಪ್ರವೇಶಿಸಿ")
                : t("Create account", "ಖಾತೆ ತೆರೆಯಿರಿ")}
            </button>
          </div>
        </form>
        <div className="secure">
          <I n="ShieldCheck" s={17} />
          {t(
            "Your photos stay on this device",
            "ನಿಮ್ಮ ಫೋಟೋಗಳು ಈ ಸಾಧನದಲ್ಲೇ ಇರುತ್ತವೆ",
          )}
        </div>
      </section>
    </main>
  );
}
function Root() {
  const [name, setName] = state(null),
    [dark, setDark] = state(read("dark", false)),
    [lang, setLang] = state(kn);
  kn = lang;
  effect(() => {
    document.documentElement.dataset.theme = dark ? "dark" : "light";
    write("dark", dark);
  }, [dark]);
  effect(() => {
    document.documentElement.lang = lang ? "kn" : "en";
    write("kn", lang);
  }, [lang]);
  effect(() => {
    warm().catch(() => {});
    api("session")
      .then((r) => {
        if (r.username) setName(r.username);
      })
      .catch(() => {});
  }, []);
  const controls = (
    <>
      <button className="language" onClick={() => setLang(!lang)}>
        <I n="Globe" s={17} />
        {kn ? "English" : "ಕನ್ನಡ"}
      </button>
      <IconButton
        n={dark ? "Sun" : "Moon"}
        title={dark ? "Light mode" : "Dark mode"}
        onClick={() => setDark(!dark)}
      />
    </>
  );
  return name === null ? (
    <Access enter={setName} controls={controls} />
  ) : (
    <App user={name} controls={controls} leave={() => setName(null)} />
  );
}
function Analytics({ rows }) {
  let [monthly, setMonthly] = state(false),
    [mass, setMass] = state(50);
  const s = stats(rows),
    periods = distribution(rows, monthly),
    max = Math.max(...periods.map((i) => i.n), 1);
  const possible = rows.filter(
    (r) =>
      r.source !== "sample" &&
      r.decision !== "pending" &&
      labels.includes(category(r)) &&
      category(r) !== "trash",
  ).length;
  return (
    <>
      <div className="metrics">
        {[
          ["Total scans", s.total],
          ["Accepted", s.accepted],
          ["Needs review", s.pending],
          ["Corrected", s.corrected],
          ["Avg. confidence", s.score === null ? "—" : percent(s.score)],
          ["Avg. inference", s.ms === null ? "—" : s.ms.toFixed(1) + " ms"],
        ].map(([k, v]) => (
          <div key={k}>
            <small>{k}</small>
            <strong>{v}</strong>
          </div>
        ))}
      </div>
      <div className="two">
        <section className="panel padded">
          <h2>Material distribution</h2>
          {Object.entries(s.counts).map(([m, n]) => (
            <div key={m} className="rank">
              <span>{label(m)}</span>
              <div className="bar">
                <i style={{ width: (100 * n) / (s.total || 1) + "%" }} />
              </div>
              <b>{n}</b>
            </div>
          ))}
        </section>
        <section className="panel padded">
          <div className="between">
            <h2>Scan activity</h2>
            <select
              aria-label="Trend period"
              value={monthly ? "month" : "day"}
              onChange={(e) => setMonthly(e.target.value === "month")}
            >
              <option value="day">Daily</option>
              <option value="month">Monthly</option>
            </select>
          </div>
          <div className="trend">
            {periods.map(({ label, n }) => (
              <div key={label}>
                <b>{n}</b>
                <i style={{ height: (140 * n) / max + "px" }} />
                <small>{label}</small>
              </div>
            ))}
          </div>
          <p>
            Includes sample scans you selected. {s.reviewed} reviewed in total.
          </p>
        </section>
      </div>
      <section className="panel padded">
        <h2>
          <I n="Leaf" />
          Potential recycling weight
        </h2>
        <p>
          Estimate only. Assumes one distinct recyclable item per accepted or
          reviewed non-sample scan, excluding trash and unknown items. No weight
          or recovery is measured.
        </p>
        <label>
          Assumed grams per item{" "}
          <input
            className="number"
            type="number"
            min="0"
            max="100000"
            value={mass}
            onChange={(e) =>
              setMass(Math.min(100000, Math.max(0, Number(e.target.value))))
            }
          />
        </label>{" "}
        {possible} items × {mass} g ={" "}
        <b>{((possible * mass) / 1000).toFixed(2)} kg</b>
        <p>
          The starting value of 50 g is an editable example. Use your own
          measured average.
        </p>
      </section>
    </>
  );
}
function Model({ ev, ready, rows }) {
  const [real, change] = state(true);
  const [locator, setLocator] = state(null);
  effect(() => {
    fetch("engine/items.json")
      .then((r) => r.json())
      .then(setLocator)
      .catch(() => {});
  }, []);
  if (!ev) return <p>Evaluation unavailable. Reload to retry.</p>;
  const data = real ? ev.realwaste : ev,
    old = real ? ev.previous_realwaste : ev.baseline;
  return (
    <>
      <section className="panel padded">
        <div className="between wrap">
          <h2>
            <I n="Cpu" />
            MobileNetV3 Large
          </h2>
          <select
            aria-label="Dataset"
            value={real ? "real" : "trash"}
            onChange={(e) => change(e.target.value === "real")}
          >
            <option value="real">RealWaste</option>
            <option value="trash">TrashNet</option>
          </select>
        </div>
        <p>
          EcoSort · {local ? "ONNX Runtime CPU" : "ONNX Runtime Web"} · {ready}{" "}
          · 224 × 224 RGB · {data.test} held-out images
        </p>
        <div className="metrics">
          {[
            ["Top-1 accuracy", (data.accuracy * 100).toFixed(2) + "%"],
            ["Previous model", (old.accuracy * 100).toFixed(2) + "%"],
            ["Top-3 accuracy", percent(data.top3)],
            ["Macro F1", percent(data.metrics["macro avg"]["f1-score"])],
            ["Calibration error", percent(data.ece10)],
            ["Correct", data.correct + " / " + data.test],
          ].map(([k, v]) => (
            <div key={k}>
              <small>{k}</small>
              <strong>{v}</strong>
            </div>
          ))}
        </div>
        <p>
          Scores use the six shared classes before rejection. The separate
          filter flagged {ev.gate.detected} of {ev.gate.test} held-out food,
          textile and vegetation photos. It also flagged {ev.gate.false_reject}{" "}
          supported photos. A score cannot guarantee the material. A separate
          three-way classifier matched 223 of 233 known food, textile and
          vegetation photos when evaluated in isolation. Its suggestions always
          need review.
        </p>
      </section>
      <section className="panel padded locStats">
        <h2>
          <I n="ScanSearch" />
          Camera and scene detection
        </h2>
        <p>
          A second network finds objects at 320 × 320 pixels. EcoSort then
          analyses each crop separately. Small and overlapping items can be
          missed or grouped together.
        </p>
        {locator?.holdout && (
          <>
            <div className="locGrid">
              <div>
                <small>Test scenes</small>
                <strong>{locator.holdout.photos}</strong>
              </div>
              <div>
                <small>Box precision</small>
                <strong>{percent(locator.holdout.precision)}</strong>
              </div>
              <div>
                <small>Box recall</small>
                <strong>{percent(locator.holdout.recall)}</strong>
              </div>
              <div>
                <small>Multi-item recall</small>
                <strong>{percent(locator.multiple.recall)}</strong>
              </div>
            </div>
            <p>
              Each match needs at least 50% intersection over union with an
              annotated box. These results measure location only. They do not
              measure the accuracy of a cropped item's material.
            </p>
          </>
        )}
        <h3>Additional review checks</h3>
        <p>
          The latest check matched 201 of 216 battery images, 326 of 342
          footwear images and 261 of 270 electronics images on a held-out split.
          Verify every suggestion. A missed warning cannot establish safety.
        </p>
      </section>
      <div className="two">
        <section className="panel padded scroll">
          <h2>Per-class results</h2>
          <table>
            <thead>
              <tr>
                <th>Class</th>
                <th>Precision</th>
                <th>Recall</th>
                <th>F1</th>
              </tr>
            </thead>
            <tbody>
              {labels.map((k) => (
                <tr key={k}>
                  <td>{label(k)}</td>
                  {["precision", "recall", "f1-score"].map((m) => (
                    <td key={m}>{percent(data.metrics[k][m])}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </section>
        <section className="panel padded scroll">
          <h2>Confusion matrix</h2>
          <p>True labels by row, predicted labels by column.</p>
          <table className="matrix">
            <thead>
              <tr>
                <th></th>
                {labels.map((k) => (
                  <th key={k}>{cap(k).slice(0, 3)}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {data.matrix.map((row, i) => (
                <tr key={i}>
                  <td>{label(labels[i])}</td>
                  {row.map((n, j) => (
                    <td
                      key={j}
                      style={{
                        background:
                          "rgba(27,178,130," +
                          (n / Math.max(...row)) * 0.35 +
                          ")",
                      }}
                    >
                      {n}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      </div>
      <section className="panel padded">
        <h2>{t("About the model", "ಮಾದರಿಯ ಬಗ್ಗೆ")}</h2>
        <p>
          {t(
            "A frozen image encoder feeds three neural classifiers that share a single forward pass. Scores are temperature-scaled using validation data. Predictions below 80% enter review.",
            "ಆರು ವಸ್ತುಗಳ ಮಾದರಿ. 80% ಕ್ಕಿಂತ ಕಡಿಮೆ ಅಂಕಗಳಿಗೆ ಪರಿಶೀಲನೆ ಬೇಕು.",
          )}
        </p>
        <p>
          Original MobileNetV2 benchmark · 438 / 505 (86.73%) on TrashNet. This
          model recognises one item at a time and cannot certify household
          recycling eligibility or hazardous waste.
        </p>
        <a href="evaluation.json" target="_blank">
          Evaluation JSON
        </a>{" "}
        ·{" "}
        <a href="credits.txt" target="_blank">
          Sources and licences
        </a>
      </section>
    </>
  );
}
function Records({ rows, open, remove }) {
  const [count, setCount] = state(25);
  if (!rows.length)
    return (
      <div className="empty">
        <I n="ClipboardCheck" s={35} />
        <h3>No matching scans</h3>
        <p>Scan a photo or change your filters.</p>
      </div>
    );
  return (
    <>
      <div className="scroll">
        <table className="records">
          <thead>
            <tr>
              {[
                "Material",
                "Source",
                "Confidence",
                "Status",
                "Your label",
                "Scanned",
                "",
              ].map((k) => (
                <th key={k}>{k}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.slice(0, count).map((r) => (
              <tr key={r.id}>
                <td>
                  <button className="textBtn" onClick={() => open(r)}>
                    {label(r.suggestion || r.label)}
                    {r.suggestion ? "?" : ""}
                  </button>
                </td>
                <td>{tags[r.source]}</td>
                <td>{r.label === "unknown" ? "—" : percent(r.score)}</td>
                <td>
                  <Status r={r} />
                </td>
                <td>{r.confirmed ? label(r.confirmed) : "—"}</td>
                <td>
                  {new Date(r.created).toLocaleString("en-IN", {
                    dateStyle: "medium",
                    timeStyle: "short",
                  })}
                </td>
                <td>
                  <div className="row">
                    <button className="textBtn" onClick={() => open(r)}>
                      {r.decision === "pending" ? "Review" : "View"}
                    </button>
                    <IconButton
                      title="Delete scan"
                      n="Trash2"
                      onClick={() => remove(r)}
                    />
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {count < rows.length && (
        <button className="outline" onClick={() => setCount(count + 25)}>
          Show more
        </button>
      )}
    </>
  );
}
function download(data, name, mime) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([data], { type: mime }));
  a.download = "EcoSort-" + name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 6000);
}
function App({ user, leave, controls }) {
  const [page, setPage] = state("studio"),
    [modal, show] = state(""),
    [mode, setMode] = state("upload"),
    [r, set] = state(null),
    [rows, saveRows] = state([]);
  const [busy, setBusy] = state(false),
    [error, fail] = state(""),
    [drag, setDrag] = state(false),
    [img, setImg] = state(photo("studio")),
    [health, setHealth] = state("Starting");
  const [savePref, savePrefSet] = state(read("history", true)),
    [ev, setEval] = state(null),
    [picked, pick] = state(null),
    [choice, choose] = state("");
  const [list, setList] = state([]),
    [filter, filterSet] = state("all"),
    [status, statusSet] = state("all"),
    [processing, processingSet] = state(false);
  const input = ref(),
    lock = ref(false),
    cancel = ref(false),
    urls = ref([]),
    cache = ref(new Map()),
    reviewLock = ref(false);
  const queue = rows.filter((x) => x.decision === "pending");
  const visible = (page === "review" ? queue : rows).filter(
    (x) =>
      (filter === "all" || filter === category(x)) &&
      (status === "all" || x.decision === status),
  );
  const reportRows =
    page === "model"
      ? []
      : page === "history" || page === "review"
        ? visible
        : rows;
  function go(key) {
    setPage(key);
    show("");
    filterSet("all");
    statusSet("all");
    window.scrollTo(0, 0);
    fail("");
  }
  function display(row) {
    set(row);
    setImg(cache.current.get(row.id) || photo(row.sample));
    show("");
    go("studio");
    setMode("upload");
  }
  function correct(row) {
    pick(row);
    choose(row.suggestion || row.label);
    show("correct");
  }
  function remove(row) {
    pick(row);
    show("remove");
  }
  function remember(row) {
    saveRows((old) => [row, ...old.filter((x) => x.id !== row.id)]);
  }
  async function refresh() {
    if (!user) return;
    try {
      let all = [],
        part;
      do {
        part = await api("history?offset=" + all.length);
        all.push(...part.map((x) => ({ ...x, saved: true })));
      } while (part.length === 1000);
      saveRows((old) => [
        ...old.filter((x) => !all.some((y) => x.id === y.id)),
        ...all,
      ]);
    } catch (e) {
      fail(e.message);
    }
  }
  function rememberUrl(id, url) {
    cache.current.set(id, url);
    if (cache.current.size > 24) {
      const key = cache.current.keys().next().value,
        old = cache.current.get(key);
      cache.current.delete(key);
      if (old.startsWith("blob:")) URL.revokeObjectURL(old);
    }
  }
  async function run(
    files,
    source = "upload",
    sample = "",
    save = savePref,
    first = false,
    sceneValid = null,
  ) {
    if (lock.current || !files.length) return;
    if (files.length > 20) {
      fail("Choose up to 20 photos at a time.");
      return;
    }
    const many = !sceneValid && (files.length > 1 || source === "batch");
    if (many) {
      setMode("batch");
      setList([]);
      source = "batch";
    } else if (source === "sample") setMode("upload");
    lock.current = true;
    cancel.current = false;
    setBusy(true);
    fail("");
    let out = [],
      outcomes = [],
      errors = [];
    if (!sceneValid && source !== "camera") {
      set(null);
      setImg(sample ? photo(sample) : "");
    }
    try {
      for (let i = 0; i < files.length && !cancel.current; i++) {
        if (sceneValid && !sceneValid()) break;
        let url = "",
          record,
          blob = files[i];
        try {
          if (sample) {
            const res = await fetch(photo(sample));
            if (!res.ok) throw Error("Sample unavailable.");
            blob = await res.blob();
          }
          if (blob.size > 8388608) throw Error("big");
          url = sample ? photo(sample) : URL.createObjectURL(blob);
          if (!sceneValid && source !== "camera") setImg(url);
          const persist = !!(user && save && !first);
          record = await classify(blob, source, sample, persist);
          if (sceneValid && !sceneValid()) {
            if (url.startsWith("blob:")) URL.revokeObjectURL(url);
            if (local && record.saved) remember(record);
            break;
          }
          outcomes[i] = record;
          setHealth("Ready");
          rememberUrl(record.id, url);
          set(record);
          setImg(url);
          if (!first && save) remember(record);
          if (
            !first &&
            !many &&
            !sceneValid &&
            source !== "camera" &&
            matchMedia("(max-width:720px)").matches
          )
            requestAnimationFrame(() =>
              document
                .querySelector(".result")
                ?.scrollIntoView({ block: "start" }),
            );
          if (many) {
            out.push({ ...record, title: blob.name });
            setList([...out]);
          }
          if (persist && !local) {
            try {
              const saved = await api("history", json(record));
              const update = (x) =>
                x?.id === record.id ? { ...x, created: saved.created } : x;
              saveRows((old) => old.map(update));
              outcomes[i] = update(record);
              set(update);
            } catch (e) {
              const update = (x) =>
                x?.id === record.id ? { ...x, saved: false } : x;
              saveRows((old) => old.map(update));
              outcomes[i] = update(record);
              set(update);
              errors.push("Result kept for this session only. " + e.message);
            }
          }
        } catch (e) {
          if (url.startsWith("blob:")) URL.revokeObjectURL(url);
          if (!sceneValid && source !== "camera") {
            setImg("");
            set(null);
          }
          errors.push((many ? "Item " + (i + 1) + " · " : "") + errorText(e));
        }
      }
    } finally {
      lock.current = false;
      setBusy(false);
      fail(errors.join(" "));
    }
    return outcomes;
  }
  const sample = (k) => run([null], "sample", k);
  effect(() => {
    refresh();
    fetch("evaluation.json")
      .then((x) => x.json())
      .then(setEval)
      .catch(() => fail("Cannot load evaluation data."));
    warm()
      .then(() => setHealth("Ready"))
      .catch(() => setHealth("Unavailable"));
    run([null], "sample", "studio", false, true);
    return () => {
      cancel.current = true;
      for (let url of cache.current.values())
        if (url.startsWith("blob:")) URL.revokeObjectURL(url);
    };
  }, []);
  async function review(row, k) {
    if (reviewLock.current) return;
    reviewLock.current = true;
    fail("");
    try {
      let update = { ...row, confirmed: k, decision: "reviewed" };
      if (user && !row.saved && row.sample && savePref) {
        if (local) {
          const blob = await (await fetch(photo(row.sample))).blob();
          const persisted = await classify(blob, "sample", row.sample, true);
          update = { ...update, id: persisted.id, saved: true };
        } else {
          await api("history", json(row));
          update.saved = true;
        }
      }
      if (update.saved)
        await api("history/" + update.id, json({ label: k }, "PUT"));
      set((old) => (old?.id === row.id ? update : old));
      setList((old) =>
        old.map((x) => (x.id === row.id ? { ...x, ...update } : x)),
      );
      if (
        row.saved ||
        update.saved ||
        rows.some((x) => x.id === row.id) ||
        (row.source === "sample" && savePref)
      )
        remember(update);
      show("");
    } catch (e) {
      show("");
      fail(e.message);
    } finally {
      reviewLock.current = false;
    }
  }
  async function purge(target) {
    try {
      if (user && (target?.saved || !target))
        await api("history" + (target ? "/" + target.id : ""), {
          method: "DELETE",
        });
      for (let [id, url] of cache.current)
        if (!target || id === target.id) {
          if (url.startsWith("blob:")) URL.revokeObjectURL(url);
          cache.current.delete(id);
        }
      saveRows((old) => (target ? old.filter((x) => x.id !== target.id) : []));
      setList((old) => (target ? old.filter((x) => x.id !== target.id) : []));
      if (!target || target.id === r?.id) {
        set(null);
        setImg("");
      }
      show("");
    } catch (e) {
      show("");
      fail(e.message);
    }
  }
  async function exit(remove = false) {
    try {
      if (user)
        await api(remove ? "account" : "logout", {
          method: remove ? "DELETE" : "POST",
        });
      leave();
    } catch (e) {
      show("");
      fail(e.message);
    }
  }
  async function report(kind) {
    processingSet(true);
    try {
      if (kind === "CSV")
        download(toCSV(reportRows), page + ".csv", "text/csv;charset=utf-8");
      else {
        const { pdf } = await import("./report.mjs");
        download(
          await pdf(reportRows, stats(reportRows), ev, page),
          page + ".pdf",
          "application/pdf",
        );
      }
      show("");
    } catch (e) {
      show("");
      fail("Export failed. " + e.message);
    } finally {
      processingSet(false);
    }
  }
  const close = () => show("");
  const current = nav.find((x) => x[0] === page);
  const recordProps = { open: display, remove };
  const modalTitles = {
    settings: t("Settings", "ಸೆಟ್ಟಿಂಗ್‌ಗಳು"),
    examples: "Original TrashNet samples",
    tips: "Photo tips",
    zoom: "Image preview",
    correct: t("Review prediction", "ಫಲಿತಾಂಶ ಪರಿಶೀಲನೆ"),
    assistant: "Recycling assistant",
    export: "Export report",
    clear: "Clear history?",
    remove: "Delete this scan?",
    account: "Delete your account?",
    about: "About EcoSort",
  };
  return (
    <>
      <header className="top">
        <div className="shell topInner">
          <button onClick={() => go("studio")} aria-label="EcoSort home">
            <Brand />
          </button>
          <nav>
            {nav.map(([key, icon, en, ka]) => (
              <button
                key={key}
                className={key === page ? "active" : ""}
                onClick={() => go(key)}
              >
                <I n={icon} s={18} />
                {t(en, ka)}
                {key === "review" && queue.length > 0 && (
                  <span>{queue.length}</span>
                )}
              </button>
            ))}
          </nav>
          <div className="controls">
            {controls}
            <IconButton
              cls="mobileHelp"
              title="Recycling assistant"
              n="MessageCircle"
              onClick={() => show("assistant")}
            />
            <IconButton
              title="Settings"
              n="Settings"
              onClick={() => show("settings")}
            />
            <button
              className="avatar"
              title={user || "Guest · account settings"}
              onClick={() => show("settings")}
            >
              {user ? user.slice(0, 2).toUpperCase() : <I n="UserRound" />}
            </button>
          </div>
        </div>
      </header>
      <main className="shell dashboard">
        <div className="between pageTitle">
          <div>
            <h1>
              {page === "studio"
                ? t("Recognition studio", "ವಸ್ತು ಗುರುತಿಸುವಿಕೆ")
                : page === "review"
                  ? t("Review centre", "ಪರಿಶೀಲನಾ ಕೇಂದ್ರ")
                  : page === "model"
                    ? t("Model performance", "ಮಾದರಿ ಫಲಿತಾಂಶ")
                    : t(current[2], current[3])}
            </h1>
            <p>
              {page === "studio"
                ? t(
                    "Scan one item, or choose Scene to find multiple items in a photo or video.",
                    "ವಸ್ತುವನ್ನು ಗುರುತಿಸಲು ಒಂದೇ ವಸ್ತುವಿನ ಫೋಟೋ ಹಾಕಿ.",
                  )
                : page === "history"
                  ? "Find, review and export your past predictions."
                  : page === "analytics"
                    ? "Your scans and reviews at a glance."
                    : page === "review"
                      ? "Check uncertain results and save verified labels."
                      : "Compare material scores, item detection and review checks."}
            </p>
          </div>
          {page === "studio" ? (
            <button className="health" onClick={() => go("model")}>
              <i className={health === "Ready" ? "on" : ""} />
              {health === "Ready"
                ? t("Model ready", "ಮಾದರಿ ಸಿದ್ಧ")
                : "Model " + health.toLowerCase()}
            </button>
          ) : (
            <button className="outline" onClick={() => show("export")}>
              <I n="Download" />
              Export
            </button>
          )}
        </div>
        {error && (
          <div role="alert" className="error between">
            <span>{error}</span>
            <IconButton n="X" title="Dismiss" onClick={() => fail("")} />
          </div>
        )}
        {page === "studio" && (
          <>
            <div className="workspace">
              <section className="panel input">
                <div className="between modes">
                  <div className="row">
                    {[
                      ["upload", "Image", t("Image", "ಫೋಟೋ")],
                      ["camera", "Camera", t("Live camera", "ಕ್ಯಾಮೆರಾ")],
                      ["scene", "ScanSearch", t("Scene", "ದೃಶ್ಯ")],
                      ["batch", "Layers", t("Batch", "ಗುಂಪು")],
                    ].map(([k, n, text]) => (
                      <button
                        key={k}
                        className={mode === k ? "active" : ""}
                        disabled={busy}
                        onClick={() => {
                          if (
                            k !== mode &&
                            (k === "camera" ||
                              k === "scene" ||
                              mode === "camera" ||
                              mode === "scene")
                          ) {
                            set(null);
                            setImg("");
                          }
                          setMode(k);
                          fail("");
                        }}
                      >
                        <I n={n} s={18} />
                        {text}
                      </button>
                    ))}
                  </div>
                  <button className="tips" onClick={() => show("tips")}>
                    <I n="Lightbulb" s={17} />
                    <span>{t("Photo tips", "ಸಲಹೆ")}</span>
                  </button>
                </div>
                {mode === "camera" || mode === "scene" ? (
                  <Camera
                    key={mode}
                    scene={mode === "scene"}
                    busy={busy}
                    paused={!!modal}
                    history={savePref}
                    current={r}
                    Icon={I}
                    scan={(files, log, valid) =>
                      run(
                        files,
                        mode === "camera" ? "camera" : "scene",
                        "",
                        log,
                        false,
                        valid,
                      )
                    }
                    clear={() => {
                      set(null);
                      setImg("");
                    }}
                    choose={(row) => {
                      set(row);
                      setImg(cache.current.get(row.id) || "");
                    }}
                    upload={() => {
                      setMode("upload");
                      set(null);
                      setImg("");
                      requestAnimationFrame(() => input.current?.click());
                    }}
                  />
                ) : (
                  <>
                    <div
                      className={
                        "stage " +
                        (drag ? "drag " : "") +
                        (busy ? "scanning " : "") +
                        (img === photo("studio") ? "hero" : "")
                      }
                      onDragOver={(e) => {
                        e.preventDefault();
                        setDrag(true);
                      }}
                      onDragLeave={() => setDrag(false)}
                      onDrop={(e) => {
                        e.preventDefault();
                        setDrag(false);
                        run([...e.dataTransfer.files], mode);
                      }}
                    >
                      {mode === "batch" && !list.length && !busy ? (
                        <button
                          className="drop"
                          onClick={() => input.current.click()}
                        >
                          <I n="Images" s={42} />
                          <b>Drop up to 20 images</b>
                          <span>Each item is scanned separately.</span>
                        </button>
                      ) : img ? (
                        <>
                          <img
                            src={img}
                            alt={r?.sample ? "Selected sample" : "Scan preview"}
                          />
                          <span className="tag">
                            <I n="Image" s={15} />
                            {img.startsWith("images/") ||
                            img.startsWith("examples/")
                              ? t("Sample image", "ಮಾದರಿ ಚಿತ್ರ")
                              : t("Your photo", "ನಿಮ್ಮ ಫೋಟೋ")}
                          </span>
                          <IconButton
                            title="Enlarge image"
                            n="Maximize2"
                            cls="expand"
                            onClick={() => show("zoom")}
                          />
                        </>
                      ) : (
                        <button
                          className="drop"
                          onClick={() => input.current.click()}
                        >
                          <I n="ImagePlus" s={38} />
                          {r
                            ? "Photo not stored. Choose another image."
                            : "Drop a photo or browse files"}
                        </button>
                      )}
                      {busy && <div className="scanbeam" />}
                      {drag && <b className="cover">Drop to scan</b>}
                    </div>
                    <div className="uploadLine">
                      <input
                        ref={input}
                        type="file"
                        multiple
                        hidden
                        accept="image/jpeg,image/png,image/webp"
                        onChange={(e) => {
                          run([...e.target.files], mode);
                          e.target.value = "";
                        }}
                      />
                      {busy && mode === "batch" ? (
                        <button
                          className="outline"
                          onClick={() => (cancel.current = true)}
                        >
                          Stop batch
                        </button>
                      ) : (
                        <button
                          className="primary"
                          disabled={busy}
                          onClick={() => input.current.click()}
                        >
                          <I n="Upload" s={19} />
                          {mode === "batch"
                            ? "Choose images"
                            : t("Upload image", "ಫೋಟೋ ಹಾಕಿ")}
                        </button>
                      )}
                      <div>
                        {t("or drag and drop here", "ಅಥವಾ ಇಲ್ಲಿ ಎಳೆದು ಬಿಡಿ")}
                        <small>
                          JPG, PNG, WebP · 8 MB{" "}
                          {mode === "batch" ? "each" : "max"}
                        </small>
                      </div>
                    </div>
                    {mode === "batch" ? (
                      <div className="batch">
                        {list.length > 0 && (
                          <strong>{list.length} scanned</strong>
                        )}
                        {list.map((x) => (
                          <button
                            className="between"
                            key={x.id}
                            onClick={() => {
                              set(x);
                              setImg(cache.current.get(x.id));
                            }}
                          >
                            <span>{x.title}</span>
                            <b>
                              {label(category(x))}
                              {x.confirmed
                                ? " · Reviewed"
                                : x.label === "unknown"
                                  ? " · Verify"
                                  : " · " + percent(x.score)}
                            </b>
                          </button>
                        ))}
                      </div>
                    ) : (
                      <Samples
                        selected={r?.sample}
                        choose={sample}
                        disabled={busy}
                      />
                    )}
                  </>
                )}
              </section>
              <Results
                r={r}
                busy={busy}
                review={review}
                correct={correct}
                selectedCrop={mode === "scene" || mode === "camera" ? img : ""}
                enlarge={() => show("zoom")}
              />
            </div>
            <div className="below">
              <span>
                <I n="ShieldCheck" s={16} />
                {!user
                  ? "Guest session · History clears on exit"
                  : !savePref
                    ? "History paused"
                    : "Photos stay on this device"}
              </span>
              {r && (
                <span>
                  <I n="Cpu" s={16} />
                  MobileNetV3 Large <i /> <I n="Zap" s={15} />
                  {Math.round(r.ms)} ms
                </span>
              )}
            </div>
            {rows.length > 0 && (
              <section className="panel padded">
                <div className="between">
                  <h2>Recent scans</h2>
                  <button className="textBtn" onClick={() => go("history")}>
                    View history
                  </button>
                </div>
                <Records rows={rows.slice(0, 4)} {...recordProps} />
              </section>
            )}
          </>
        )}
        {page === "analytics" && <Analytics rows={rows} />}
        {page === "model" && <Model ev={ev} ready={health} rows={rows} />}
        {["history", "review"].includes(page) && (
          <section className="panel padded">
            <div className="between wrap">
              <h2>
                {visible.length}{" "}
                {page === "review"
                  ? "pending"
                  : visible.length === 1
                    ? "scan"
                    : "scans"}
              </h2>
              <div className="row wrap">
                <select
                  aria-label="Filter material"
                  value={filter}
                  onChange={(e) => filterSet(e.target.value)}
                >
                  <option value="all">All materials</option>
                  {materials.map((k) => (
                    <option key={k} value={k}>
                      {label(k)}
                    </option>
                  ))}
                </select>
                {page === "history" && (
                  <>
                    <select
                      aria-label="Filter status"
                      value={status}
                      onChange={(e) => statusSet(e.target.value)}
                    >
                      <option value="all">All statuses</option>
                      {["accepted", "pending", "reviewed"].map((k) => (
                        <option key={k} value={k}>
                          {label(k)}
                        </option>
                      ))}
                    </select>
                    <button
                      className="danger compact"
                      disabled={busy || !rows.length}
                      onClick={() => show("clear")}
                    >
                      Clear all
                    </button>
                  </>
                )}
              </div>
            </div>
            <Records rows={visible} {...recordProps} />
          </section>
        )}
        <footer>
          <span>EcoSort · Jayanth K C</span>
          <button onClick={() => show("about")}>About &amp; credits</button>
        </footer>
      </main>
      <button
        className="assistant"
        onClick={() => show("assistant")}
        aria-label="Recycling assistant"
      >
        <I n="MessageCircle" s={22} />
        <span>{t("Ask EcoSort", "ಸಹಾಯ")}</span>
      </button>
      {modal && (
        <Modal
          title={modalTitles[modal]}
          onClose={close}
          wide={modal === "zoom"}
        >
          {modal === "zoom" && (
            <img className="max" src={img} alt="Enlarged preview" />
          )}
          {modal === "assistant" && (
            <GuideBoundary material={r ? category(r) : "unknown"}>
              <Assistant r={r} />
            </GuideBoundary>
          )}
          {modal === "tips" && (
            <>
              <p>
                Use Image for one item, Scene for several items in a photo or
                video, and Batch for separate files. Leave space between objects
                and use even lighting.
              </p>
              <p>
                For mixed items or risky waste, ask your local collector. Use a
                still JPG, PNG or WebP up to 8 MB and 16 megapixels.
              </p>
              <p>
                Live camera checks steady frames automatically. Turn Auto scan
                off for manual capture. Choose Capture, check the frozen photo,
                then use it or retake it. If an item is missed, choose Select
                area and drag around it. Camera and video history are optional.
              </p>
              <button className="outline" onClick={() => show("examples")}>
                Try original samples
              </button>
            </>
          )}
          {modal === "examples" && (
            <>
              <p>These seven original examples include difficult cases.</p>
              <div className="thumbs">
                {originals.map((k) => (
                  <button
                    disabled={busy}
                    key={k}
                    className="thumb"
                    title={k}
                    onClick={() => {
                      go("studio");
                      sample(k);
                    }}
                  >
                    <img src={photo(k)} alt={k} />
                  </button>
                ))}
              </div>
            </>
          )}
          {modal === "settings" && (
            <>
              <h3 className="profile">{user ? "@" + user : "Guest session"}</h3>
              <p>
                {user
                  ? "Your labels, scores and reviews are private to this account."
                  : "Sign in to save history across sessions."}{" "}
                Photos only stay in memory for previews.
              </p>
              <label className="option">
                <input
                  type="checkbox"
                  checked={savePref}
                  onChange={(e) => {
                    savePrefSet(e.target.checked);
                    write("history", e.target.checked);
                  }}
                />
                Keep upload, scene photo and sample history
              </label>
              <p>
                Camera and video history are opt-in each time. Signing out
                clears guest scans. Reviews do not train the model.
              </p>
              <div className="row wrap">
                <button
                  className="outline"
                  disabled={busy}
                  onClick={() => exit()}
                >
                  <I n="LogOut" />
                  {user ? "Sign out" : "Back to sign in"}
                </button>
                <p>
                  Live camera checks steady frames automatically. Turn Auto scan
                  off for manual capture. Choose Capture, check the frozen
                  photo, then use it or retake it. If an item is missed, choose
                  Select area and drag around it. Camera and video history are
                  optional.
                </p>
                <button className="outline" onClick={() => show("examples")}>
                  Original samples
                </button>
              </div>
              <div className="row wrap dangerZone">
                <button
                  className="danger compact"
                  disabled={busy || !rows.length}
                  onClick={() => show("clear")}
                >
                  Clear history
                </button>
                {user && (
                  <button
                    className="danger compact"
                    disabled={busy}
                    onClick={() => show("account")}
                  >
                    Delete account
                  </button>
                )}
              </div>
            </>
          )}
          {modal === "correct" && (
            <>
              <p>
                {t("Model result", "ಮಾದರಿ ಫಲಿತಾಂಶ")} · {label(picked.label)} (top
                score {percent(picked.score)})
              </p>
              <label>
                {t("Which label is correct?", "ಸರಿಯಾದ ವರ್ಗ ಯಾವುದು?")}
                <select
                  className="full"
                  value={choice}
                  onChange={(e) => choose(e.target.value)}
                >
                  {materials.map((k) => (
                    <option value={k} key={k}>
                      {label(k)}
                    </option>
                  ))}
                </select>
              </label>
              <p>
                Use Unknown for mixed or unsupported items. A saved review is
                final.
              </p>
              <button
                className="primary"
                onClick={() => review(picked, choice)}
              >
                {t("Save review", "ಉಳಿಸಿ")}
              </button>
            </>
          )}
          {modal === "export" && (
            <>
              <p>
                {page === "model"
                  ? "Includes both datasets, class metrics and confusion matrices."
                  : reportRows.length +
                    (reportRows.length === 1
                      ? " matching record"
                      : " matching records") +
                    ", including reviewed labels."}
              </p>
              <div className="row">
                {page !== "model" && (
                  <button
                    className="outline"
                    disabled={processing}
                    onClick={() => report("CSV")}
                  >
                    <I n="FileSpreadsheet" />
                    CSV
                  </button>
                )}
                <button
                  className="primary"
                  disabled={processing || (!ev && page === "model")}
                  onClick={() => report("PDF")}
                >
                  <I n="FileText" />
                  PDF report
                </button>
              </div>
            </>
          )}
          {["clear", "remove", "account"].includes(modal) && (
            <>
              <p>
                {modal === "account"
                  ? "Your login, scans and reviews will be permanently deleted."
                  : modal === "clear"
                    ? "All scans and reviews in this workspace will be deleted."
                    : "This scan and its review will be permanently deleted."}{" "}
                This cannot be undone.
              </p>
              <div className="row">
                <button className="outline" onClick={close}>
                  Cancel
                </button>
                <button
                  className="danger"
                  onClick={() =>
                    modal === "account"
                      ? exit(true)
                      : purge(modal === "remove" ? picked : null)
                  }
                >
                  Delete
                </button>
              </div>
            </>
          )}
          {modal === "about" && (
            <>
              <p>
                EcoSort by Jayanth K C. A noncommercial educational project
                using MobileNetV3, TrashNet and RealWaste. Illustrative studio
                bottle and sign-in art are AI-generated. All predictions use the
                actual model.
              </p>
              <p>
                Estimates may be wrong. Check local recycling rules, especially
                for hazardous materials. The assistant uses a fixed knowledge
                base.
              </p>
              <a href="credits.txt" target="_blank">
                Sources and licences
              </a>
              {local && (
                <>
                  {" "}
                  ·{" "}
                  <a href="/docs" target="_blank">
                    API docs
                  </a>
                </>
              )}
            </>
          )}
        </Modal>
      )}
    </>
  );
}
ReactDOM.createRoot(document.getElementById("root")).render(<Root />);
