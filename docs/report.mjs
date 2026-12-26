export async function pdf(rows, stats, ev, mode) {
  if (!window.PDFLib)
    await new Promise((resolve, reject) => {
      const tag = document.createElement("script");
      tag.src = "./pdf-lib.min.js";
      tag.onload = resolve;
      tag.onerror = reject;
      document.head.append(tag);
    });
  const { PDFDocument, rgb, StandardFonts } = PDFLib;
  const doc = await PDFDocument.create();
  const regular = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const ink = rgb(0.07, 0.18, 0.16),
    green = rgb(0.02, 0.46, 0.33);
  let page, y;
  function text(str, x, size = 11, strong = false, color = ink) {
    page.drawText(str, { x, y, font: strong ? bold : regular, size, color });
  }
  function next() {
    page = doc.addPage([595, 842]);
    y = 787;
    text("EcoSort", 38, 20, true, green);
    text(
      "REPORT   /   " + new Date().toISOString().slice(0, 10),
      411,
      10,
      true,
    );
    y -= 17;
    page.drawLine({
      start: { x: 38, y },
      end: { x: 557, y },
      thickness: 1,
      color: green,
    });
    y -= 32;
  }
  function line(str, heading = false) {
    if (y < 62) next();
    text(str, 38, heading ? 15 : 11, heading, heading ? green : ink);
    y -= heading ? 27 : 20;
  }
  const pct = (x) => (x * 100).toFixed(2) + "%";
  next();
  if (mode === "model") {
    line("Model evaluation", true);
    for (let key of ["TrashNet", "RealWaste"]) {
      const r = key === "TrashNet" ? ev : ev.realwaste;
      const old = key === "TrashNet" ? ev.baseline : ev.previous_realwaste;
      line(key + "    /    " + r.correct + " of " + r.test + " correct", true);
      line(
        "Accuracy " +
          pct(r.accuracy) +
          "     Previous " +
          pct(old.accuracy) +
          "     Top 3 " +
          pct(r.top3) +
          "     ECE " +
          pct(r.ece10),
      );
      line(
        "Material                             Precision               Recall                    F1                    Support",
      );
      for (let label of ev.labels) {
        let m = r.metrics[label];
        text(label, 38);
        text(pct(m.precision), 164);
        text(pct(m.recall), 267);
        text(pct(m["f1-score"]), 370);
        text(String(m.support), 466);
        y -= 19;
      }
      y -= 8;
      line(
        "Confusion matrix   /   reference rows and predicted columns in the order above",
      );
      for (const row of r.matrix) {
        row.forEach((v, i) => text(String(v), 38 + 82 * i));
        y -= 16;
      }
      y -= 16;
    }
    line(
      "Top-1 before abstention. These results do not measure performance on your camera.",
    );
    const d = ev.locator || (await (await fetch("engine/items.json")).json());
    const review = ev.aux || (await (await fetch("engine/review.json")).json());
    next();
    line("Camera and scene detection", true);
    line(
      "The detector first places boxes around likely items. A separate model then scores each crop.",
    );
    line(
      "This page measures location and review suggestions. Page one measures material labels.",
    );
    y -= 4;
    line("Locating items", true);
    line(
      d.source_train +
        " training photos with " +
        d.source_boxes +
        " annotated boxes, plus " +
        d.mosaic +
        " training mosaics.",
    );
    line(
      d.tuning +
        " tuning photos. Selected epoch " +
        d.epoch +
        " with a detection threshold of " +
        d.threshold +
        ".",
    );
    line(
      "A match requires at least 50% overlap by intersection over union. Each box may match once.",
    );
    y -= 4;
    for (const [title, key] of [
      ["All test scenes", "holdout"],
      ["Multi-item subset", "multiple"],
    ]) {
      const r = d[key];
      line(title + "    /    " + r.photos + " photos", true);
      line(
        r.matches +
          " matched objects from " +
          r.reference_boxes +
          " annotated boxes and " +
          r.detections +
          " predictions.",
      );
      line(
        "Precision " +
          pct(r.precision) +
          "        Recall " +
          pct(r.recall) +
          "        F1 " +
          pct(r.f1),
      );
      y -= 4;
    }
    line("Camera use", true);
    line(
      "Keep items apart. For an overlooked item, freeze the photo and drag a box with Select area.",
    );
    line(
      "Small and overlapping objects remain difficult. A box can also contain several materials.",
    );
    line(
      "Median CPU time for the locator alone was " +
        d.median_cpu_ms.toFixed(1) +
        " ms. Device and full scan times vary.",
    );
    y -= 4;
    line("Additional review suggestions", true);
    line(
      "The review head uses " +
        review.auxiliary_examples +
        " additional examples across its training and evaluation splits.",
    );
    line(
      "It was retrained with " +
        review.augmented_train +
        " crops of training images. Test results are descriptive.",
    );
    for (const i of [1, 2, 3]) {
      const row = review.matrix[i],
        count = row.reduce((a, b) => a + b, 0);
      const name = review.labels[i];
      text(name[0].toUpperCase() + name.slice(1), 38, 11, true);
      text(row[i] + " correct suggestions from " + count + " images", 166);
      text(pct(row[i] / count) + " recall", 414);
      y -= 21;
    }
    y -= 6;
    line(
      "The extra head did not flag any of the " +
        review.matrix[0][0] +
        " base test images in this run.",
    );
    line(
      "Inspect suggestions before sorting. An unflagged object may still need special collection.",
    );
    line(
      "No combined camera accuracy or real-world disposal safety rate has been established.",
    );
    y -= 10;
    line("Sources", true);
    line(
      "TrashNet, RealWaste, Student Garbage Classifier, Garbage Classification and E-Waste Image Dataset.",
    );
    line(
      "See guide/VISION.md and docs/credits.txt in the source package for details.",
    );
  } else {
    line(mode === "review" ? "Review history" : "Classification summary", true);
    line(
      "Records " +
        rows.length +
        "     Accepted " +
        stats.accepted +
        "     Pending " +
        stats.pending +
        "     Corrected " +
        stats.corrected,
    );
    line(
      "Mean score " +
        (stats.score === null ? "-" : pct(stats.score)) +
        "     Mean inference " +
        (stats.ms === null ? "-" : stats.ms.toFixed(1) + " ms"),
    );
    for (const group of [
      Object.entries(stats.counts).slice(0, 6),
      Object.entries(stats.counts).slice(6, 10),
      Object.entries(stats.counts).slice(10),
    ])
      line(group.map(([k, v]) => k + " " + v).join("    "));
    line(
      "Selected records include any manually requested samples. Dates in UTC.",
    );
    y -= 12;
    function header() {
      [
        "Time",
        "Source",
        "Model label",
        "Score",
        "Status",
        "Your label",
      ].forEach((s, i) =>
        text(s, [38, 160, 226, 316, 383, 470][i], 10, true, green),
      );
      y -= 19;
    }
    header();
    for (const r of rows) {
      if (y < 52) {
        next();
        header();
      }
      const values = [
        r.created.slice(0, 16).replace("T", " "),
        r.source,
        r.label,
        pct(r.score),
        r.decision,
        r.confirmed || "-",
      ];
      values.forEach((s, i) => text(s, [38, 160, 226, 316, 383, 470][i], 10));
      y -= 17;
    }
  }
  doc
    .getPages()
    .forEach((p, i) =>
      p.drawText(
        "EcoSort   /   Jayanth K C                                    " +
          (i + 1) +
          "  /  " +
          doc.getPageCount(),
        { x: 38, y: 24, size: 9, font: regular, color: green },
      ),
    );
  return doc.save();
}
