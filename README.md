# EcoSort

[**Try the live demo**](https://ecosort-materials.openoleander4.chatgpt.site/) · [Test results](model/evaluation.json) · [Training code](train.py) · [API tests](test_ecosort.py)

EcoSort predicts whether a photo shows cardboard, glass, metal, paper, plastic or trash. It flags low-confidence predictions for review and lets a person correct any label. Both versions support English and Kannada.

| Held-out accuracy | Test photos | Macro F1 | Review threshold |
| --- | --- | --- | --- |
| 86.73% | 438 correct out of 505 | 0.838 | Below 80% |

The figures describe this AI-assisted rebuild of a team project using public TrashNet data. The evaluation uses the exported Python model.

## Try it in a minute

1. Open the [demo](https://ecosort-materials.openoleander4.chatgpt.site/). The bottle should be classified as plastic. The first visit downloads about 11 MB of model and runtime files.
2. Select **Glass**. Its top score falls below 80%, so EcoSort marks it pending.
3. Select **Trash**. The model confidently predicts paper for this sample. Select **Trash** in the review menu and click **Save review** to see both labels side by side.

![EcoSort running locally with a paper photo](preview.png)

## Two ways to run EcoSort

| | Browser demo | Local application |
| --- | --- | --- |
| Inference | ONNX Runtime Web and WebAssembly | Python, NumPy and ONNX Runtime |
| Interface | React in the browser | React served by FastAPI |
| History | Current tab, up to 20 records | SQLite on the local machine |
| Photo handling | Processed in the browser | Processed in memory by the local server |
| Entry points | [Web app](docs/index.html) and [browser inference](docs/engine/classifier.mjs) | [API](app.py) and [inference](classifier.py) |

## Start on Windows

1. Clone this repository or use **Code → Download ZIP** and **Extract All**.
2. In VS Code choose **File → Open Folder** and open the folder containing `app.py` and `Start-Windows.bat`.
3. Choose **Terminal → New Terminal**. In PowerShell run the command below. You can also double-click the launcher in File Explorer.

```powershell
.\Start-Windows.bat
```

The launcher uses `py -3.12` even if your default Python is 3.9. It creates a local .venv, installs packages from PyPI on the first run and runs 10 tests. The model and example photos are included. Keep the terminal open and visit [EcoSort](http://127.0.0.1:8001) if your browser does not open. Press Ctrl+C to stop.

## Check the result

| Choose a sample | Expected top score | What to check |
| --- | --- | --- |
| Paper | Paper, about 99.9% | Accepted |
| Glass | Glass, about 54.8% | Pending |
| Trash | Paper, about 94.3% | A real mistake. Select Trash and click Save review. |

The 80% rule flags scores strictly below 0.80. Browser scores can vary slightly because of image decoding and resizing. After a correction, refresh the page and check **Recent predictions**. The model label and your answer remain separate. Reviews do not change the model. You can also upload one JPG, PNG or WebP under 8 MB and 16 megapixels, with each dimension at least 32 pixels.

## How it works

- FastAPI serves a React interface, an image endpoint and a review history. The [local API reference](http://127.0.0.1:8001/docs) may need internet for its documentation assets. The main app loads its scripts locally.
- The app resizes the photo to 224 × 224 pixels, normalizes it and averages MobileNetV2 features from the image and its horizontal flip. A logistic regression model produces six scores with temperature scaling.
- The SQLite file `history.sqlite3` contains timestamps, predicted labels, top scores, status and optional review labels. The app does not write photos to disk. History shows the latest 20 rows. To start fresh, stop the app and move the database to a backup folder.
- The server binds to the local computer. It is a single-user demo. Use a simple background and one object. Complex scenes, mixed materials and unknown categories may receive high scores for incorrect classes. The app cannot determine which items your local recycling service accepts.

## Verify the experiment

The [TrashNet archive](https://github.com/garythung/trashnet) contained 2,527 photos. Three byte-identical duplicates were removed before stratified splitting. The training set has 1,716 photos, validation has 303 and testing has 505. The split is at image level, so visually similar items may occur across sets. Validation log loss determined the regularization and temperature. One candidate reached the 800-iteration limit during fitting. The exported model was independently run on all 505 test photos to verify the saved confusion matrix. Trash was the weakest class by recall, with 15 of 27 examples correct.

See [metrics and confusion matrix](model/evaluation.json), [split manifest](model/split.csv) and [sources and licenses](NOTICE.md). Rows in the matrix are reference labels and columns are predictions. To verify the full test set without training, download the [original resized ZIP](https://raw.githubusercontent.com/garythung/trashnet/master/data/dataset-resized.zip) and run the following command with its file path.

```powershell
.\.venv\Scripts\python.exe evaluate.py "$HOME\Downloads\dataset-resized.zip"
```

## Developer commands

A manual Windows setup is available if the launcher is blocked.

```powershell
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m unittest -v
.\.venv\Scripts\python.exe app.py
```

For Linux or macOS with Python 3.12, use the following commands.

```sh
python3.12 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
.venv/bin/python -m unittest -v
.venv/bin/python app.py
```

For VS Code debugging, choose **Python: Select Interpreter** and select the project .venv, then **Run EcoSort**. If port 8001 is busy, check whether EcoSort is already running. To use a different port, run `python -m uvicorn app:app --host 127.0.0.1 --port 8002` with the project environment active.

Optional retraining downloads the public images and backbone, verifies both archives and overwrites the model and metrics. Work in a copy. With the project environment active, run `python -m pip install -r requirements-train.txt`, then `python train.py`. Small differences are possible across platforms. The optional React build command is `npx --yes esbuild@0.24.2 ui.jsx --target=es2020 --outfile=static/app.js`. The compiled app is already included.

## Browser build

The [docs](docs/) directory contains the complete static demo and its runtime assets. To preview it locally, run `python -m http.server 8080 --bind 127.0.0.1 --directory docs` at the repository root, then open [the browser preview](http://127.0.0.1:8080/). This is also the folder to serve if you choose GitHub Pages. Changes on GitHub do not automatically update the independently hosted live demo.

After changing [browser-ui.jsx](browser-ui.jsx), run `npx --yes esbuild@0.24.2 browser-ui.jsx --format=esm --target=es2020 --outfile=docs/app.js`. After retraining the Python model, run `python sync_web_model.py` to refresh browser weights, samples and metrics. Recheck both versions before publishing a new result.

For a cross-check with Python 3.12 and Node.js 22 or newer installed, run `python verify_browser.py` in the project environment. This checks all seven demo photos with the browser inference code and compares them against the Python predictions. It does not require a browser session.

## Credits

See [source attribution](NOTICE.md) and [browser components and licenses](docs/credits.txt) for TrashNet, MobileNetV2, React and ONNX Runtime.
