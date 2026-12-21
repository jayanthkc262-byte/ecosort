const { useState, useEffect, useRef } = React;
const classes = ["cardboard", "glass", "metal", "paper", "plastic", "trash"];
const kn = {
  cardboard: "\u0CB0\u0C9F\u0CCD\u0C9F\u0CBF\u0CA8 \u0CAA\u0CC6\u0C9F\u0CCD\u0C9F\u0CBF\u0C97\u0CC6",
  glass: "\u0C97\u0CBE\u0C9C\u0CC1",
  metal: "\u0CB2\u0CCB\u0CB9",
  paper: "\u0C95\u0CBE\u0C97\u0CA6",
  plastic: "\u0CAA\u0CCD\u0CB2\u0CBE\u0CB8\u0CCD\u0C9F\u0CBF\u0C95\u0CCD",
  trash: "\u0C87\u0CA4\u0CB0\u0CC6 \u0CA4\u0CCD\u0CAF\u0CBE\u0C9C\u0CCD\u0CAF",
  pending: "\u0CAA\u0CB0\u0CBF\u0CB6\u0CC0\u0CB2\u0CA8\u0CC6 \u0CAC\u0CC7\u0C95\u0CC1",
  accepted: "\u0CB8\u0CCD\u0CB5\u0CC0\u0C95\u0CC3\u0CA4",
  reviewed: "\u0CAA\u0CB0\u0CBF\u0CB6\u0CC0\u0CB2\u0CBF\u0CB8\u0CB2\u0CBE\u0C97\u0CBF\u0CA6\u0CC6"
};
const pct = (x) => (x * 100).toFixed(1) + "%";
async function api(path, options) {
  const res = await fetch("/api/" + path, options);
  const data = await res.json();
  if (!res.ok) throw Error(data.detail || "Try again.");
  return data;
}
function App() {
  const [local, setLocal] = useState(false);
  const t = (en, ka) => local ? ka : en, name = (k) => local ? kn[k] : k[0].toUpperCase() + k.slice(1);
  const [stats, setStats] = useState(null), [rows, setRows] = useState([]);
  const [result, setResult] = useState(null), [choice, setChoice] = useState("");
  const [url, setUrl] = useState(""), [sample, setSample] = useState("");
  const [error, setError] = useState(""), [busy, setBusy] = useState(false);
  const picker = useRef(null);
  const refresh = () => api("history").then(setRows).catch((e) => setError(e.message));
  useEffect(() => {
    refresh();
    api("evaluation").then(setStats).catch((e) => setError(e.message));
  }, []);
  useEffect(() => () => {
    if (url.startsWith("blob:")) URL.revokeObjectURL(url);
  }, [url]);
  useEffect(() => {
    document.documentElement.lang = local ? "kn" : "en";
  }, [local]);
  async function run(file, k) {
    if (busy || !file && !k) return;
    setError("");
    setBusy(true);
    setResult(null);
    setSample("");
    setUrl("");
    try {
      if (k) file = await (await fetch("/samples/" + k + ".jpg")).blob();
      if (file.size > 8 * 1024 * 1024) throw Error("Choose a photo under 8 MB.");
      const data = await api("predict", { method: "POST", headers: { "Content-Type": "application/octet-stream" }, body: file });
      setUrl(URL.createObjectURL(file));
      setSample(k);
      setResult(data);
      setChoice(data.label);
      await refresh();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  async function save() {
    setBusy(true);
    setError("");
    try {
      const row = await api("history/" + result.id, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ label: choice }) });
      setResult({ ...result, ...row });
      await refresh();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  return /* @__PURE__ */ React.createElement("main", null, /* @__PURE__ */ React.createElement("nav", null, /* @__PURE__ */ React.createElement("strong", null, /* @__PURE__ */ React.createElement("i", { "aria-hidden": "true" }, /* @__PURE__ */ React.createElement("svg", { width: "23", height: "23", viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: "1.8", strokeLinecap: "round" }, /* @__PURE__ */ React.createElement("path", { d: "M5 18C1 8 10 6 20 3c0 11-3 19-15 15ZM3 21 15 10M9 15v-4m1 3h5" }))), " EcoSort"), /* @__PURE__ */ React.createElement("div", null, /* @__PURE__ */ React.createElement("a", { href: "/docs", target: "_blank", rel: "noreferrer" }, "API docs"), /* @__PURE__ */ React.createElement("button", { onClick: () => setLocal(!local) }, local ? "English" : "\u0C95\u0CA8\u0CCD\u0CA8\u0CA1"))), /* @__PURE__ */ React.createElement("header", null, /* @__PURE__ */ React.createElement("div", null, /* @__PURE__ */ React.createElement("h1", null, t("What material is this?", "\u0C87\u0CA6\u0CC1 \u0CAF\u0CBE\u0CB5 \u0CB5\u0CB8\u0CCD\u0CA4\u0CC1?")), /* @__PURE__ */ React.createElement("p", null, t("Choose a sample or upload a photo of one item against a plain background.", "\u0CAE\u0CBE\u0CA6\u0CB0\u0CBF\u0CAF\u0CA8\u0CCD\u0CA8\u0CC1 \u0C86\u0CB0\u0CBF\u0CB8\u0CBF \u0C85\u0CA5\u0CB5\u0CBE \u0CB8\u0CB0\u0CB3 \u0CB9\u0CBF\u0CA8\u0CCD\u0CA8\u0CC6\u0CB2\u0CC6\u0CAF \u0CAE\u0CC7\u0CB2\u0CC6 \u0C92\u0C82\u0CA6\u0CC1 \u0CB5\u0CB8\u0CCD\u0CA4\u0CC1\u0CB5\u0CBF\u0CA8 \u0CAB\u0CCB\u0C9F\u0CCB \u0CB9\u0CBE\u0C95\u0CBF."))), stats && /* @__PURE__ */ React.createElement("div", { className: "stat" }, /* @__PURE__ */ React.createElement("b", null, pct(stats.accuracy)), t("Test accuracy", "\u0CAA\u0CB0\u0CC0\u0C95\u0CCD\u0CB7\u0CBE \u0CA8\u0CBF\u0C96\u0CB0\u0CA4\u0CC6"), " \xB7 ", stats.correct, "/", stats.test)), error && /* @__PURE__ */ React.createElement("p", { className: "error", role: "alert" }, error), /* @__PURE__ */ React.createElement("div", { className: "grid" }, /* @__PURE__ */ React.createElement("section", null, /* @__PURE__ */ React.createElement("h2", null, t("Photo", "\u0CAB\u0CCB\u0C9F\u0CCB")), /* @__PURE__ */ React.createElement("div", { className: "preview", onDragOver: (e) => e.preventDefault(), onDrop: (e) => {
    e.preventDefault();
    run(e.dataTransfer.files[0]);
  } }, url ? /* @__PURE__ */ React.createElement("img", { src: url, alt: t("Current photo", "\u0C86\u0CAF\u0CCD\u0CA6 \u0CAB\u0CCB\u0C9F\u0CCB") }) : /* @__PURE__ */ React.createElement("div", null, /* @__PURE__ */ React.createElement("span", { "aria-hidden": "true" }, "\u2295"), t("Drop a photo here", "\u0C87\u0CB2\u0CCD\u0CB2\u0CBF \u0CAB\u0CCB\u0C9F\u0CCB \u0CB9\u0CBE\u0C95\u0CBF"))), /* @__PURE__ */ React.createElement("input", { ref: picker, type: "file", accept: "image/jpeg,image/png,image/webp", hidden: true, onChange: (e) => {
    run(e.target.files[0]);
    e.target.value = "";
  } }), /* @__PURE__ */ React.createElement("div", { className: "line" }, /* @__PURE__ */ React.createElement("button", { className: "primary", disabled: busy, onClick: () => picker.current.click() }, t("Upload photo", "\u0CAB\u0CCB\u0C9F\u0CCB \u0CB9\u0CBE\u0C95\u0CBF")), /* @__PURE__ */ React.createElement("small", null, "JPG, PNG, WebP \xB7 8 MB")), /* @__PURE__ */ React.createElement("h3", null, t("Try a sample", "\u0CAE\u0CBE\u0CA6\u0CB0\u0CBF \u0C86\u0CB0\u0CBF\u0CB8\u0CBF")), /* @__PURE__ */ React.createElement("div", { className: "samples" }, classes.map((k) => /* @__PURE__ */ React.createElement("button", { key: k, className: sample === k ? "selected" : "", disabled: busy, onClick: () => run(null, k) }, /* @__PURE__ */ React.createElement("img", { src: "/samples/" + k + ".jpg", alt: "" }), name(k))))), /* @__PURE__ */ React.createElement("section", { "aria-live": "polite" }, /* @__PURE__ */ React.createElement("h2", null, t("Prediction", "\u0CAE\u0CC1\u0CA8\u0CCD\u0CB8\u0CC2\u0C9A\u0CA8\u0CC6")), result ? /* @__PURE__ */ React.createElement(React.Fragment, null, /* @__PURE__ */ React.createElement("div", { className: "line" }, /* @__PURE__ */ React.createElement("strong", { className: "big" }, name(result.label)), /* @__PURE__ */ React.createElement("b", { className: "tag" }, name(result.decision))), sample && /* @__PURE__ */ React.createElement("p", null, t("Sample label", "\u0CAE\u0CBE\u0CA6\u0CB0\u0CBF\u0CAF \u0CB5\u0CB0\u0CCD\u0C97"), " \xB7 ", /* @__PURE__ */ React.createElement("b", null, name(sample))), /* @__PURE__ */ React.createElement("div", { className: "scores" }, Object.entries(result.scores).sort((a, b) => b[1] - a[1]).map(([k, n]) => /* @__PURE__ */ React.createElement("div", { className: "row", key: k }, /* @__PURE__ */ React.createElement("span", null, name(k)), /* @__PURE__ */ React.createElement("div", { className: "track" }, /* @__PURE__ */ React.createElement("div", { style: { width: pct(n) } })), /* @__PURE__ */ React.createElement("b", null, pct(n))))), /* @__PURE__ */ React.createElement("small", null, t("Scores below 80% are flagged for review. A high score can still be wrong.", "80% \u0C95\u0CCD\u0C95\u0CBF\u0C82\u0CA4 \u0C95\u0CA1\u0CBF\u0CAE\u0CC6 \u0C85\u0C82\u0C95\u0C97\u0CB3\u0CBF\u0C97\u0CC6 \u0CAA\u0CB0\u0CBF\u0CB6\u0CC0\u0CB2\u0CA8\u0CC6 \u0CAC\u0CC7\u0C95\u0CC1. \u0CB9\u0CC6\u0C9A\u0CCD\u0C9A\u0CBF\u0CA8 \u0C85\u0C82\u0C95\u0CB5\u0CC2 \u0CA4\u0CAA\u0CCD\u0CAA\u0CBF\u0CB0\u0CAC\u0CB9\u0CC1\u0CA6\u0CC1.")), /* @__PURE__ */ React.createElement("hr", null), result.confirmed ? /* @__PURE__ */ React.createElement("b", null, t("Saved label", "\u0C89\u0CB3\u0CBF\u0CB8\u0CBF\u0CA6 \u0CB5\u0CB0\u0CCD\u0C97"), " \xB7 ", name(result.confirmed)) : /* @__PURE__ */ React.createElement(React.Fragment, null, /* @__PURE__ */ React.createElement("label", { htmlFor: "choice" }, t("Which label is correct?", "\u0CB8\u0CB0\u0CBF\u0CAF\u0CBE\u0CA6 \u0CB5\u0CB0\u0CCD\u0C97 \u0CAF\u0CBE\u0CB5\u0CC1\u0CA6\u0CC1?")), /* @__PURE__ */ React.createElement("div", { className: "line" }, /* @__PURE__ */ React.createElement("select", { id: "choice", value: choice, onChange: (e) => setChoice(e.target.value) }, classes.map((k) => /* @__PURE__ */ React.createElement("option", { key: k, value: k }, name(k)))), /* @__PURE__ */ React.createElement("button", { className: "primary", disabled: busy, onClick: save }, t("Save review", "\u0C89\u0CB3\u0CBF\u0CB8\u0CBF"))))) : /* @__PURE__ */ React.createElement("div", { className: "empty" }, /* @__PURE__ */ React.createElement("b", null, busy ? t("Classifying\u2026", "\u0CB5\u0CB0\u0CCD\u0C97\u0CC0\u0C95\u0CB0\u0CA3\u2026") : t("Waiting for a photo", "\u0CAB\u0CCB\u0C9F\u0CCB \u0C86\u0CB0\u0CBF\u0CB8\u0CBF")), /* @__PURE__ */ React.createElement("p", null, t("Your result and scores for all six categories will appear here.", "\u0C86\u0CB0\u0CC1 \u0CB5\u0CB0\u0CCD\u0C97\u0C97\u0CB3 \u0CAB\u0CB2\u0CBF\u0CA4\u0CBE\u0C82\u0CB6 \u0C87\u0CB2\u0CCD\u0CB2\u0CBF \u0C95\u0CBE\u0CA3\u0CBF\u0CB8\u0CC1\u0CA4\u0CCD\u0CA4\u0CA6\u0CC6."))))), /* @__PURE__ */ React.createElement("section", { className: "history" }, /* @__PURE__ */ React.createElement("h2", null, t("Recent predictions", "\u0C87\u0CA4\u0CCD\u0CA4\u0CC0\u0C9A\u0CBF\u0CA8 \u0CAB\u0CB2\u0CBF\u0CA4\u0CBE\u0C82\u0CB6\u0C97\u0CB3\u0CC1")), rows.length ? /* @__PURE__ */ React.createElement("table", null, /* @__PURE__ */ React.createElement("thead", null, /* @__PURE__ */ React.createElement("tr", null, ["ID", t("Model", "\u0CAE\u0CBE\u0CA6\u0CB0\u0CBF"), t("Score", "\u0C85\u0C82\u0C95"), t("Status", "\u0CB8\u0CCD\u0CA5\u0CBF\u0CA4\u0CBF"), t("Your label", "\u0CA8\u0CBF\u0CAE\u0CCD\u0CAE \u0CB5\u0CB0\u0CCD\u0C97")].map((v) => /* @__PURE__ */ React.createElement("th", { key: v }, v)))), /* @__PURE__ */ React.createElement("tbody", null, rows.map((row) => /* @__PURE__ */ React.createElement("tr", { key: row.id }, /* @__PURE__ */ React.createElement("td", null, "#", row.id), /* @__PURE__ */ React.createElement("td", null, name(row.label)), /* @__PURE__ */ React.createElement("td", null, pct(row.score)), /* @__PURE__ */ React.createElement("td", null, name(row.decision)), /* @__PURE__ */ React.createElement("td", null, row.confirmed ? name(row.confirmed) : "\u2014"))))) : /* @__PURE__ */ React.createElement("p", null, t("No photos classified yet.", "\u0C87\u0CA8\u0CCD\u0CA8\u0CC2 \u0CAF\u0CBE\u0CB5\u0CC1\u0CA6\u0CC7 \u0CAB\u0CCB\u0C9F\u0CCB \u0CB5\u0CB0\u0CCD\u0C97\u0CC0\u0C95\u0CB0\u0CBF\u0CB8\u0CB2\u0CBE\u0C97\u0CBF\u0CB2\u0CCD\u0CB2."))), /* @__PURE__ */ React.createElement("footer", null, t("Local demo \xB7 Only prediction history is stored, never your photos. Reviews do not retrain the model.", "\u0CB8\u0CCD\u0CA5\u0CB3\u0CC0\u0CAF \u0CA1\u0CC6\u0CAE\u0CCA \xB7 \u0C85\u0C82\u0C95 \u0CAE\u0CA4\u0CCD\u0CA4\u0CC1 \u0CB5\u0CB0\u0CCD\u0C97 \u0CAE\u0CBE\u0CA4\u0CCD\u0CB0 \u0C89\u0CB3\u0CBF\u0CAF\u0CC1\u0CA4\u0CCD\u0CA4\u0CB5\u0CC6. \u0CAA\u0CB0\u0CBF\u0CB6\u0CC0\u0CB2\u0CA8\u0CC6\u0CAF\u0CBF\u0C82\u0CA6 \u0CAE\u0CBE\u0CA6\u0CB0\u0CBF \u0CAC\u0CA6\u0CB2\u0CBE\u0C97\u0CC1\u0CB5\u0CC1\u0CA6\u0CBF\u0CB2\u0CCD\u0CB2."), /* @__PURE__ */ React.createElement("br", null), "MobileNetV2 \xB7 TrashNet \xB7 Gary Thung & Mindy Yang"));
}
ReactDOM.createRoot(document.getElementById("root")).render(/* @__PURE__ */ React.createElement(App, null));
