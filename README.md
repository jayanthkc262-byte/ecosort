# EcoSort – AI-Based Waste Classification

[Open the live application](https://ecosort-studio.prosperousolm128.chatgpt.site) · [Model report](reports/Model-Evaluation.pdf) · [API and installation](guide/OPERATIONS.md) · [Training and evaluation](guide/MODEL.md) · [Portfolio and interview guide](guide/INTERVIEW.md)

EcoSort locates items in photos, live camera frames and recorded clips, compares likely materials and flags uncertain results for review. The hosted version runs image inference in a browser worker. Signed-in users can keep prediction metadata across devices. The Windows package includes an independent Python, FastAPI and SQLite version.

**Project owner** Jayanth K C · Educational project with AI-assisted development. This release retains the original [repository address](https://github.com/jayanthkc262-byte/ecosort) and leaves the [previous deployment](https://ecosort-materials.openoleander4.chatgpt.site/) available.

![Sign in or choose a guest session](reports/EcoSort-Login.jpg)

## Start in a browser

1. Choose **Create account** for persistent history, or **Continue as guest** for temporary scans. Use a unique password. There is no password recovery service.
2. Use **Image** for one item, **Live camera** to scan or capture a still, **Scene** for several objects or a video, and **Batch** for up to 20 separate photos. Supported formats are still JPEG, PNG and WebP, up to 8 MiB and 16 MP per file.
3. Compare the top three scores. Use **View all** for the full distribution. When unsure, take a closer photo in even light. Confirm a label or correct it once.
4. Open **Analytics** to examine daily or monthly trends, **Review** for pending items, **History** for filtered CSV and PDF exports and **Model** for the benchmark and confusion matrices.
5. **Settings** controls scan logging, deletion and sign-out. Camera logging is opt-in. The first studio bottle is a demo and is not logged automatically. Manually selected samples are counted and identified as samples.

![Recognition studio with an actual prediction on an illustrative sample](reports/EcoSort-Studio.jpg)

## Camera and scene scanning

Try **Scene** → **Try sample scene**. Click an item to inspect it. Use **Select area** to draw around a missed object. For an ordinary photo, open **Live camera**, turn off **Auto scan**, choose **Capture** and inspect the image before scanning. The [camera guide](guide/VISION.md) covers video, privacy, supported controls, training and evaluation.

The detector found 310 of 430 annotated objects on 297 test photos. In the 42 multi-item photos it found 69 of 175 objects. Use separate photos for difficult items. A detector match measures location only.

![Live EcoSort identification of five bottles and the selected crop](reports/EcoSort-Scene.jpg)

## Results

The table reports top-1 material predictions before abstention across six shared classes. Each original and upgraded pair uses exactly the same test photos.

| Test data | MobileNetV2 baseline | EcoSort | Difference |
|---|---:|---:|---:|
| TrashNet | 438 / 505 · 86.73% | 460 / 505 · 91.09% | +4.36 percentage points |
| RealWaste | 345 / 718 · 48.05% | 641 / 718 · 89.28% | +41.23 percentage points |

The update uses a pretrained MobileNetV3 Large encoder, three trained neural classifier heads, an extra scope filter and a classifier for review suggestions. It also uses additional labelled training data. The gains cannot be attributed to architecture alone.

Modelled materials are cardboard, glass, metal, paper, plastic and general trash. Food waste, textiles, vegetation, batteries, electronics and footwear can appear as **suggestions for verification**. A score measures relative evidence among learned classes. It cannot certify recyclability or identify dangerous substances. A photo of an electronic device, a battery or several items may still receive a confident wrong answer.

## Run locally on Windows

Extract the archive completely. Install 64-bit Python 3.12 with the Python launcher. Double-click **Start-Windows.bat**. First use downloads Python dependencies, creates a private environment and runs the tests. There is no paid API, separate model download or GPU requirement. Keep the terminal open and visit [localhost](http://127.0.0.1:8001). Local and public accounts are separate.

For VS Code, open this directory, select the interpreter in `.venv` and choose **Run EcoSort** or **Run all tests** in the debugger. The previous standalone review exercise, including its simulated inputs, is preserved under `extras/review-demo`. It is disconnected from all production predictions.

## Publish on Netlify

Install Node.js 22.12 or later and run **Publish-Netlify.bat** to publish the website and account API under your own Netlify project. A new host starts with an empty account store. See the [Netlify instructions](guide/NETLIFY.md) for sign-in, deployment and verification.

## Historical validation

The earlier release reported 30 application tests, 23 JavaScript tests including the Netlify account integration test and 14 separate tests from the supplied review exercise. The browser runtime and Python also agreed on 18 decoded classification fixtures and 27 detector inputs. [Test notes](guide/QA.md) distinguish runtime, browser, account and camera coverage. Use [source attribution](NOTICE.md) and the [licence inventory](docs/credits.txt) before redistributing.

## Problem and solution

Manual sorting is inconsistent when waste materials look similar. EcoSort combines learned visual features, material classification, confidence-based review and rule-based recycling guidance. It supports human decisions rather than certifying disposal safety.

## System architecture

```mermaid
flowchart TD
 A[Image upload / camera / video] --> B[React interface]
 B --> C[Browser worker: ONNX detector and classifier]
 B --> D[Local FastAPI: ONNX CPU classifier]
 C --> E[Confidence and scope review]
 D --> E
 E --> F[User confirmation and rule-based guidance]
 F --> G[Authenticated metadata storage]
 G --> H[Analytics and CSV/PDF export]
```

The hosted and local paths are alternatives; the local browser still handles item detection. See [TECHNICAL.md](TECHNICAL.md) for the full technical guide and [publication checks](reports/PUBLICATION-CHECKS.md) for current verification limits. Raw datasets are not bundled. Review [NOTICE.md](NOTICE.md) before redistribution, particularly the unresolved RealWaste licensing discrepancy.

## Source map

| Area | Entry point |
|---|---|
| React studio | `src/ui.jsx`, `src/core.mjs`, `src/engine.mjs`, `docs/style.css` |
| Browser inference | `docs/engine/worker.mjs`, `docs/engine/classifier.mjs` |
| Python inference and accounts | `classifier.py`, `app.py`, `accounts.py`, `storage.py` |
| Portable hosted API | `hosting/api.ts`, `hosting/index.ts`, `hosting/migrations/` |
| Camera and detection | `src/Camera.jsx`, `src/scanner.mjs`, `docs/engine/locate.mjs`, `vision/` |
| Reproduction | `train.py`, `release.py`, `evaluate.py`, `verify_browser.py`, `benchmark.py` |
| Metrics and audit | `model/manifest.csv`, `model/evaluation.json`, `reports/` |
