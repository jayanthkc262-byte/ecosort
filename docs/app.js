import { predict, labels } from "./engine/classifier.mjs";
const { useState, useEffect, useRef } = React;
const sampleNames = ["bottle", ...labels];
const kn = {
  cardboard: "\u0CB0\u0C9F\u0CCD\u0C9F\u0CC1",
  glass: "\u0C97\u0CBE\u0C9C\u0CC1",
  metal: "\u0CB2\u0CCB\u0CB9",
  paper: "\u0C95\u0CBE\u0C97\u0CA6",
  plastic: "\u0CAA\u0CCD\u0CB2\u0CBE\u0CB8\u0CCD\u0C9F\u0CBF\u0C95\u0CCD",
  trash: "\u0C87\u0CA4\u0CB0\u0CC6 \u0CA4\u0CCD\u0CAF\u0CBE\u0C9C\u0CCD\u0CAF",
  bottle: "\u0CAC\u0CBE\u0C9F\u0CB2\u0CBF",
  pending: "\u0CAA\u0CB0\u0CBF\u0CB6\u0CC0\u0CB2\u0CA8\u0CC6 \u0CAC\u0CC7\u0C95\u0CC1",
  accepted: "\u0CB8\u0CCD\u0CB5\u0CC0\u0C95\u0CC3\u0CA4",
  reviewed: "\u0CAA\u0CB0\u0CBF\u0CB6\u0CC0\u0CB2\u0CBF\u0CB8\u0CB2\u0CBE\u0C97\u0CBF\u0CA6\u0CC6"
};
const pct = (x) => (x * 100).toFixed(x > 0.99 || x < 0.01 ? 2 : 1) + "%";
const key = "ecosort-v1";
function history() {
  try {
    const rows = JSON.parse(sessionStorage.getItem(key) || "[]");
    return Array.isArray(rows) ? rows : [];
  } catch {
    return [];
  }
}
function App() {
  const [local, setLocal] = useState(false);
  const t = (en, ka) => local ? ka : en, name = (k) => local ? kn[k] : k[0].toUpperCase() + k.slice(1);
  const [rows, setRows] = useState(history), [result, setResult] = useState(null), [choice, setChoice] = useState("");
  const [url, setUrl] = useState("images/bottle.jpg"), [sample, setSample] = useState("bottle");
  const [error, setError] = useState(""), [busy, setBusy] = useState(true), [drag, setDrag] = useState(false);
  const picker = useRef(null), about = useRef(null), counter = useRef(0), lock = useRef(false);
  useEffect(() => {
    run(null, "bottle", true);
  }, []);
  useEffect(() => () => {
    if (url.startsWith("blob:")) URL.revokeObjectURL(url);
  }, [url]);
  useEffect(() => {
    document.documentElement.lang = local ? "kn" : "en";
  }, [local]);
  useEffect(() => {
    try {
      sessionStorage.setItem(key, JSON.stringify(rows));
    } catch {
    }
  }, [rows]);
  function remember(row) {
    const entry = { id: row.id, label: row.label, score: row.score, decision: row.decision, confirmed: row.confirmed };
    setRows((old) => [entry, ...old.filter((x) => x.id !== row.id)].slice(0, 20));
  }
  async function run(file, k, first = false) {
    if (lock.current || !file && !k) return;
    lock.current = true;
    setDrag(false);
    setBusy(true);
    setError("");
    setResult(null);
    try {
      if (k) {
        setSample(k);
        setUrl("images/" + k + ".jpg");
        const response = await fetch("images/" + k + ".jpg");
        if (!response.ok) throw Error("network");
        file = await response.blob();
      } else {
        if (file.size > 8 * 1024 * 1024) throw Error("big");
        if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) throw Error("invalid");
        setSample("");
        setUrl(URL.createObjectURL(file));
      }
      const data = await predict(file);
      const item = { ...data, id: Date.now() + "-" + counter.current++ };
      setResult(item);
      setChoice(item.label);
      if (!first) remember(item);
    } catch (e) {
      setError(e.message);
      setSample("");
      setUrl("");
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  function review() {
    const row = { ...result, decision: "reviewed", confirmed: choice };
    setResult(row);
    remember(row);
  }
  const issues = {
    big: t("Choose a file under 8 MB.", "8 MB \u0C97\u0CBF\u0C82\u0CA4 \u0C95\u0CA1\u0CBF\u0CAE\u0CC6 \u0C97\u0CBE\u0CA4\u0CCD\u0CB0\u0CA6 \u0CAB\u0CCB\u0C9F\u0CCB \u0C86\u0CB0\u0CBF\u0CB8\u0CBF."),
    invalid: t("Choose a readable JPEG, PNG or WebP photo.", "JPEG, PNG \u0C85\u0CA5\u0CB5\u0CBE WebP \u0CAB\u0CCB\u0C9F\u0CCB \u0C86\u0CAF\u0CCD\u0C95\u0CC6\u0CAE\u0CBE\u0CA1\u0CBF."),
    size: t("Use an image at least 32 pixels on each side and up to 16 megapixels.", "\u0C95\u0CA8\u0CBF\u0CB7\u0CCD\u0CA0 32 \u0CAA\u0CBF\u0C95\u0CCD\u0CB8\u0CC6\u0CB2\u0CCD \u0CAE\u0CA4\u0CCD\u0CA4\u0CC1 \u0C97\u0CB0\u0CBF\u0CB7\u0CCD\u0CA0 16 \u0CAE\u0CC6\u0C97\u0CBE\u0CAA\u0CBF\u0C95\u0CCD\u0CB8\u0CC6\u0CB2\u0CCD \u0CAB\u0CCB\u0C9F\u0CCB \u0C86\u0CB0\u0CBF\u0CB8\u0CBF.")
  };
  return /* @__PURE__ */ React.createElement("main", null, /* @__PURE__ */ React.createElement("nav", null, /* @__PURE__ */ React.createElement("strong", null, /* @__PURE__ */ React.createElement("img", { width: "36", height: "36", alt: "", src: "mark.svg" }), " EcoSort"), /* @__PURE__ */ React.createElement("div", null, /* @__PURE__ */ React.createElement("button", { className: "link", onClick: () => about.current.showModal() }, t("About the model", "\u0CAE\u0CBE\u0CA6\u0CB0\u0CBF\u0CAF \u0CAC\u0C97\u0CCD\u0C97\u0CC6")), /* @__PURE__ */ React.createElement("button", { className: "language", onClick: () => setLocal(!local) }, local ? "English" : "\u0C95\u0CA8\u0CCD\u0CA8\u0CA1"))), /* @__PURE__ */ React.createElement("header", null, /* @__PURE__ */ React.createElement("div", null, /* @__PURE__ */ React.createElement("h1", null, t("What material is this?", "\u0C87\u0CA6\u0CC1 \u0CAF\u0CBE\u0CB5 \u0CB5\u0CB8\u0CCD\u0CA4\u0CC1?")), /* @__PURE__ */ React.createElement("p", null, t("Try a sample or choose a photo of one item on a plain background.", "\u0CAE\u0CBE\u0CA6\u0CB0\u0CBF \u0C86\u0CB0\u0CBF\u0CB8\u0CBF \u0C85\u0CA5\u0CB5\u0CBE \u0CB8\u0CB0\u0CB3 \u0CB9\u0CBF\u0CA8\u0CCD\u0CA8\u0CC6\u0CB2\u0CC6\u0CAF \u0CAE\u0CC7\u0CB2\u0CC6 \u0C92\u0C82\u0CA6\u0CC1 \u0CB5\u0CB8\u0CCD\u0CA4\u0CC1\u0CB5\u0CBF\u0CA8 \u0CAB\u0CCB\u0C9F\u0CCB \u0CB9\u0CBE\u0C95\u0CBF."))), /* @__PURE__ */ React.createElement("div", { className: "stat" }, /* @__PURE__ */ React.createElement("b", null, "86.73%"), t("Test accuracy", "\u0CAA\u0CB0\u0CC0\u0C95\u0CCD\u0CB7\u0CBE \u0CA8\u0CBF\u0C96\u0CB0\u0CA4\u0CC6"), " \xB7 438/505")), /* @__PURE__ */ React.createElement("div", { className: "grid" }, /* @__PURE__ */ React.createElement("section", null, /* @__PURE__ */ React.createElement("h2", null, t("Photo", "\u0CAB\u0CCB\u0C9F\u0CCB")), /* @__PURE__ */ React.createElement(
    "div",
    {
      className: "preview" + (drag ? " drag" : ""),
      onDragOver: (e) => {
        e.preventDefault();
        setDrag(true);
      },
      onDragLeave: () => setDrag(false),
      onDrop: (e) => {
        e.preventDefault();
        setDrag(false);
        run(e.dataTransfer.files[0]);
      }
    },
    url ? /* @__PURE__ */ React.createElement("img", { src: url, alt: sample ? name(sample) : t("Your photo", "\u0C86\u0CAF\u0CCD\u0CA6 \u0CAB\u0CCB\u0C9F\u0CCB") }) : t("Drop a photo here", "\u0C87\u0CB2\u0CCD\u0CB2\u0CBF \u0CAB\u0CCB\u0C9F\u0CCB \u0CB9\u0CBE\u0C95\u0CBF")
  ), /* @__PURE__ */ React.createElement("input", { ref: picker, type: "file", accept: "image/jpeg,image/png,image/webp", hidden: true, onChange: (e) => {
    run(e.target.files[0]);
    e.target.value = "";
  } }), /* @__PURE__ */ React.createElement("div", { className: "line" }, /* @__PURE__ */ React.createElement("button", { className: "primary", disabled: busy, onClick: () => picker.current.click() }, /* @__PURE__ */ React.createElement("svg", { "aria-hidden": "true", width: "19", height: "19", viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: "1.8" }, /* @__PURE__ */ React.createElement("rect", { x: "2", y: "4", width: "20", height: "16", rx: "3" }), /* @__PURE__ */ React.createElement("circle", { cx: "8", cy: "9", r: "1.6" }), /* @__PURE__ */ React.createElement("path", { d: "m3 17 5-4 4 3 4-5 6 6" })), t("Upload photo", "\u0CAB\u0CCB\u0C9F\u0CCB \u0CB9\u0CBE\u0C95\u0CBF")), /* @__PURE__ */ React.createElement("small", null, "JPG, PNG, WebP \xB7 8 MB")), /* @__PURE__ */ React.createElement("h3", null, t("Try a sample", "\u0CAE\u0CBE\u0CA6\u0CB0\u0CBF \u0C86\u0CB0\u0CBF\u0CB8\u0CBF")), /* @__PURE__ */ React.createElement("div", { className: "samples" }, sampleNames.map((k) => /* @__PURE__ */ React.createElement("button", { key: k, "aria-pressed": sample === k, className: sample === k ? "selected" : "", disabled: busy, onClick: () => run(null, k) }, /* @__PURE__ */ React.createElement("img", { src: "images/" + k + ".jpg", alt: "" }), name(k))))), /* @__PURE__ */ React.createElement("section", { "aria-live": "polite" }, /* @__PURE__ */ React.createElement("h2", null, t("Prediction", "\u0CAE\u0CC1\u0CA8\u0CCD\u0CB8\u0CC2\u0C9A\u0CA8\u0CC6")), result ? /* @__PURE__ */ React.createElement(React.Fragment, null, /* @__PURE__ */ React.createElement("div", { className: "line prediction" }, /* @__PURE__ */ React.createElement("strong", { className: "big" }, name(result.label)), /* @__PURE__ */ React.createElement("b", { className: "tag " + result.decision }, name(result.decision))), /* @__PURE__ */ React.createElement("div", { className: "scores" }, Object.entries(result.scores).sort((a, b) => b[1] - a[1]).map(([k, n]) => /* @__PURE__ */ React.createElement("div", { className: "row", key: k }, /* @__PURE__ */ React.createElement("span", null, name(k)), /* @__PURE__ */ React.createElement("div", { className: "track" }, /* @__PURE__ */ React.createElement("div", { style: { width: pct(n) } })), /* @__PURE__ */ React.createElement("b", null, pct(n))))), /* @__PURE__ */ React.createElement("small", null, t("Scores below 80% are flagged for review. Even high scores can be wrong.", "80% \u0C95\u0CCD\u0C95\u0CBF\u0C82\u0CA4 \u0C95\u0CA1\u0CBF\u0CAE\u0CC6 \u0C85\u0C82\u0C95\u0C97\u0CB3\u0CBF\u0C97\u0CC6 \u0CAA\u0CB0\u0CBF\u0CB6\u0CC0\u0CB2\u0CA8\u0CC6 \u0CAC\u0CC7\u0C95\u0CC1. \u0CB9\u0CC6\u0C9A\u0CCD\u0C9A\u0CBF\u0CA8 \u0C85\u0C82\u0C95\u0CB5\u0CC2 \u0CA4\u0CAA\u0CCD\u0CAA\u0CBF\u0CB0\u0CAC\u0CB9\u0CC1\u0CA6\u0CC1.")), /* @__PURE__ */ React.createElement("hr", null), result.confirmed ? /* @__PURE__ */ React.createElement("b", null, t("Saved label", "\u0C89\u0CB3\u0CBF\u0CB8\u0CBF\u0CA6 \u0CB5\u0CB0\u0CCD\u0C97"), " \xB7 ", name(result.confirmed)) : /* @__PURE__ */ React.createElement(React.Fragment, null, /* @__PURE__ */ React.createElement("label", { htmlFor: "choice" }, t("Which label is correct?", "\u0CB8\u0CB0\u0CBF\u0CAF\u0CBE\u0CA6 \u0CB5\u0CB0\u0CCD\u0C97 \u0CAF\u0CBE\u0CB5\u0CC1\u0CA6\u0CC1?")), /* @__PURE__ */ React.createElement("div", { className: "line" }, /* @__PURE__ */ React.createElement("select", { id: "choice", value: choice, onChange: (e) => setChoice(e.target.value) }, labels.map((k) => /* @__PURE__ */ React.createElement("option", { key: k, value: k }, name(k)))), /* @__PURE__ */ React.createElement("button", { className: "primary", disabled: busy, onClick: review }, t("Save review", "\u0C89\u0CB3\u0CBF\u0CB8\u0CBF"))))) : /* @__PURE__ */ React.createElement("div", { className: "empty" }, busy ? /* @__PURE__ */ React.createElement(React.Fragment, null, /* @__PURE__ */ React.createElement("div", { className: "spin" }), /* @__PURE__ */ React.createElement("b", null, t("Classifying on this device\u2026", "\u0CB5\u0CB0\u0CCD\u0C97\u0CC0\u0C95\u0CB0\u0CA3\u2026")), /* @__PURE__ */ React.createElement("p", null, t("The first prediction downloads an 11 MB model and runtime.", "\u0CAE\u0CCA\u0CA6\u0CB2 \u0CAC\u0CBE\u0CB0\u0CBF 11 MB \u0CA1\u0CCC\u0CA8\u0CCD\u0CB2\u0CCB\u0CA1\u0CCD \u0C86\u0C97\u0CC1\u0CA4\u0CCD\u0CA4\u0CA6\u0CC6."))) : /* @__PURE__ */ React.createElement(React.Fragment, null, /* @__PURE__ */ React.createElement("p", { role: "alert" }, issues[error] || t("The model could not start. Check your connection and use a recent browser.", "\u0C87\u0C82\u0C9F\u0CB0\u0CCD\u0CA8\u0CC6\u0C9F\u0CCD \u0CB8\u0C82\u0CAA\u0CB0\u0CCD\u0C95\u0CB5\u0CA8\u0CCD\u0CA8\u0CC1 \u0CAA\u0CB0\u0CBF\u0CB6\u0CC0\u0CB2\u0CBF\u0CB8\u0CBF \u0CAE\u0CA4\u0CCD\u0CA4\u0CC1 \u0CAE\u0CA4\u0CCD\u0CA4\u0CC6 \u0CAA\u0CCD\u0CB0\u0CAF\u0CA4\u0CCD\u0CA8\u0CBF\u0CB8\u0CBF.")), /* @__PURE__ */ React.createElement("button", { onClick: () => run(null, "bottle") }, t("Try the bottle", "\u0CAC\u0CBE\u0C9F\u0CB2\u0CBF \u0CAE\u0CBE\u0CA6\u0CB0\u0CBF")))))), /* @__PURE__ */ React.createElement("div", { className: "privacy" }, /* @__PURE__ */ React.createElement("svg", { "aria-hidden": "true", width: "17", height: "17", viewBox: "0 0 20 20", fill: "none", stroke: "currentColor", strokeWidth: "1.6" }, /* @__PURE__ */ React.createElement("rect", { x: "4", y: "8", width: "12", height: "10", rx: "2" }), /* @__PURE__ */ React.createElement("path", { d: "M6 8V6a4 4 0 0 1 8 0v2M10 12v3" })), t("Your photos stay on this device. Review history stays in this tab.", "\u0CAB\u0CCB\u0C9F\u0CCB\u0C97\u0CB3\u0CC1 \u0CA8\u0CBF\u0CAE\u0CCD\u0CAE \u0CB8\u0CBE\u0CA7\u0CA8\u0CA6\u0CB2\u0CCD\u0CB2\u0CC7 \u0C87\u0CB0\u0CC1\u0CA4\u0CCD\u0CA4\u0CB5\u0CC6. \u0C87\u0CA4\u0CBF\u0CB9\u0CBE\u0CB8 \u0C88 \u0C9F\u0CCD\u0CAF\u0CBE\u0CAC\u0CCD\u200C\u0CA8\u0CB2\u0CCD\u0CB2\u0CBF \u0CAE\u0CBE\u0CA4\u0CCD\u0CB0 \u0C87\u0CB0\u0CC1\u0CA4\u0CCD\u0CA4\u0CA6\u0CC6.")), rows.length > 0 && /* @__PURE__ */ React.createElement("section", { className: "history" }, /* @__PURE__ */ React.createElement("div", { className: "line" }, /* @__PURE__ */ React.createElement("h2", null, t("Recent predictions", "\u0C87\u0CA4\u0CCD\u0CA4\u0CC0\u0C9A\u0CBF\u0CA8 \u0CAB\u0CB2\u0CBF\u0CA4\u0CBE\u0C82\u0CB6\u0C97\u0CB3\u0CC1")), /* @__PURE__ */ React.createElement("button", { className: "link", onClick: () => setRows([]) }, t("Clear history", "\u0C87\u0CA4\u0CBF\u0CB9\u0CBE\u0CB8 \u0C85\u0CB3\u0CBF\u0CB8\u0CBF"))), /* @__PURE__ */ React.createElement("table", null, /* @__PURE__ */ React.createElement("thead", null, /* @__PURE__ */ React.createElement("tr", null, [t("Model", "\u0CAE\u0CBE\u0CA6\u0CB0\u0CBF"), t("Score", "\u0C85\u0C82\u0C95"), t("Status", "\u0CB8\u0CCD\u0CA5\u0CBF\u0CA4\u0CBF"), t("Your label", "\u0CA8\u0CBF\u0CAE\u0CCD\u0CAE \u0CB5\u0CB0\u0CCD\u0C97")].map((v) => /* @__PURE__ */ React.createElement("th", { key: v }, v)))), /* @__PURE__ */ React.createElement("tbody", null, rows.map((row) => /* @__PURE__ */ React.createElement("tr", { key: row.id }, /* @__PURE__ */ React.createElement("td", null, name(row.label)), /* @__PURE__ */ React.createElement("td", null, pct(row.score)), /* @__PURE__ */ React.createElement("td", null, name(row.decision)), /* @__PURE__ */ React.createElement("td", null, row.confirmed ? name(row.confirmed) : "\u2014")))))), /* @__PURE__ */ React.createElement("footer", null, "EcoSort \xA0 / \xA0 MobileNetV2 \xB7 TrashNet \xB7 ONNX Runtime Web"), /* @__PURE__ */ React.createElement("dialog", { ref: about, "aria-labelledby": "info" }, /* @__PURE__ */ React.createElement("div", { className: "line" }, /* @__PURE__ */ React.createElement("h2", { id: "info" }, t("About the model", "\u0CAE\u0CBE\u0CA6\u0CB0\u0CBF\u0CAF \u0CAC\u0C97\u0CCD\u0C97\u0CC6")), /* @__PURE__ */ React.createElement("button", { onClick: () => about.current.close() }, t("Close", "\u0CAE\u0CC1\u0C9A\u0CCD\u0C9A\u0CBF"))), /* @__PURE__ */ React.createElement("p", null, t("EcoSort classifies one item into six categories. It uses a frozen MobileNetV2 feature extractor with a logistic regression classifier.", "EcoSort \u0C92\u0C82\u0CA6\u0CC1 \u0CB5\u0CB8\u0CCD\u0CA4\u0CC1\u0CB5\u0CA8\u0CCD\u0CA8\u0CC1 \u0C86\u0CB0\u0CC1 \u0CB5\u0CB0\u0CCD\u0C97\u0C97\u0CB3\u0CB2\u0CCD\u0CB2\u0CBF \u0C92\u0C82\u0CA6\u0C95\u0CCD\u0C95\u0CC6 \u0CB8\u0CC7\u0CB0\u0CBF\u0CB8\u0CC1\u0CA4\u0CCD\u0CA4\u0CA6\u0CC6. \u0C87\u0CA6\u0CC1 MobileNetV2 \u0CAE\u0CA4\u0CCD\u0CA4\u0CC1 \u0CB2\u0CBE\u0C9C\u0CBF\u0CB8\u0CCD\u0C9F\u0CBF\u0C95\u0CCD \u0CB0\u0CBF\u0C97\u0CCD\u0CB0\u0CC6\u0CB7\u0CA8\u0CCD \u0CAC\u0CB3\u0CB8\u0CC1\u0CA4\u0CCD\u0CA4\u0CA6\u0CC6.")), /* @__PURE__ */ React.createElement("p", null, t("The Python model identified 438 of 505 held-out TrashNet images correctly. Scores in your browser can vary slightly. A score describes one prediction. Test accuracy measures performance across the full test set.", "\u0CAA\u0CB0\u0CC0\u0C95\u0CCD\u0CB7\u0CC6\u0CAF 505 \u0C9A\u0CBF\u0CA4\u0CCD\u0CB0\u0C97\u0CB3\u0CB2\u0CCD\u0CB2\u0CBF 438 \u0C9A\u0CBF\u0CA4\u0CCD\u0CB0\u0C97\u0CB3\u0CA8\u0CCD\u0CA8\u0CC1 \u0CB8\u0CB0\u0CBF\u0CAF\u0CBE\u0C97\u0CBF \u0C97\u0CC1\u0CB0\u0CC1\u0CA4\u0CBF\u0CB8\u0CB2\u0CBE\u0C97\u0CBF\u0CA6\u0CC6. \u0CAC\u0CCD\u0CB0\u0CCC\u0CB8\u0CB0\u0CCD\u200C\u0CA8\u0CB2\u0CCD\u0CB2\u0CBF \u0C85\u0C82\u0C95\u0C97\u0CB3\u0CC1 \u0CB8\u0CCD\u0CB5\u0CB2\u0CCD\u0CAA \u0CAC\u0CA6\u0CB2\u0CBE\u0C97\u0CAC\u0CB9\u0CC1\u0CA6\u0CC1.")), /* @__PURE__ */ React.createElement("p", null, t("Results may be unreliable for multiple items, messy backgrounds or unknown materials. Check local recycling guidelines before disposal.", "\u0C92\u0C82\u0CA6\u0C95\u0CCD\u0C95\u0CBF\u0C82\u0CA4 \u0CB9\u0CC6\u0C9A\u0CCD\u0C9A\u0CC1 \u0CB5\u0CB8\u0CCD\u0CA4\u0CC1\u0C97\u0CB3\u0CBF\u0CA6\u0CCD\u0CA6\u0CB0\u0CC6 \u0CAB\u0CB2\u0CBF\u0CA4\u0CBE\u0C82\u0CB6 \u0CA4\u0CAA\u0CCD\u0CAA\u0CBE\u0C97\u0CAC\u0CB9\u0CC1\u0CA6\u0CC1. \u0CB8\u0CCD\u0CA5\u0CB3\u0CC0\u0CAF \u0CA4\u0CCD\u0CAF\u0CBE\u0C9C\u0CCD\u0CAF \u0CB5\u0CBF\u0C82\u0C97\u0CA1\u0CA3\u0CC6 \u0CA8\u0CBF\u0CAF\u0CAE\u0C97\u0CB3\u0CA8\u0CCD\u0CA8\u0CC1 \u0CAA\u0CB0\u0CBF\u0CB6\u0CC0\u0CB2\u0CBF\u0CB8\u0CBF.")), /* @__PURE__ */ React.createElement("p", null, t("The model runs in your browser. Reviews save up to 20 recent labels and scores in this tab and do not retrain the model.", "\u0CAE\u0CBE\u0CA6\u0CB0\u0CBF \u0CA8\u0CBF\u0CAE\u0CCD\u0CAE \u0CAC\u0CCD\u0CB0\u0CCC\u0CB8\u0CB0\u0CCD\u200C\u0CA8\u0CB2\u0CCD\u0CB2\u0CBF \u0CA8\u0CA1\u0CC6\u0CAF\u0CC1\u0CA4\u0CCD\u0CA4\u0CA6\u0CC6. \u0C88 \u0C9F\u0CCD\u0CAF\u0CBE\u0CAC\u0CCD\u200C\u0CA8\u0CB2\u0CCD\u0CB2\u0CBF \u0C87\u0CA4\u0CCD\u0CA4\u0CC0\u0C9A\u0CBF\u0CA8 20 \u0CAB\u0CB2\u0CBF\u0CA4\u0CBE\u0C82\u0CB6\u0C97\u0CB3\u0CC1 \u0CAE\u0CBE\u0CA4\u0CCD\u0CB0 \u0C89\u0CB3\u0CBF\u0CAF\u0CC1\u0CA4\u0CCD\u0CA4\u0CB5\u0CC6.")), /* @__PURE__ */ React.createElement("p", null, /* @__PURE__ */ React.createElement("a", { href: "./evaluation.json", target: "_blank", rel: "noopener" }, "Test metrics"), " \xB7 ", /* @__PURE__ */ React.createElement("a", { href: "./credits.txt", target: "_blank", rel: "noopener" }, "Sources and licenses"))));
}
ReactDOM.createRoot(document.getElementById("root")).render(/* @__PURE__ */ React.createElement(App, null));
