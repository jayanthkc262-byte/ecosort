# Installation, architecture and API

## Local start

On Windows, extract everything and double-click `Start-Windows.bat`. The launcher uses Python 3.12, installs the pinned dependencies into .venv on first use, checks the application and opens a browser. Alternatively, from PowerShell at the project root run the following.

```powershell
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m unittest -v
.\.venv\Scripts\python.exe app.py
```

On Linux or macOS create the environment with `python3.12 -m venv .venv` and use `.venv/bin/python` for the remaining commands. For a container, run `docker build -t ecosort .` followed by `docker run --rm -p 127.0.0.1:8001:8001 -v eco-data:/data ecosort`. Restrict this FastAPI edition to a trusted local computer. The example environment file lists process variables. Set them in the shell before launch. There is no automatic dotenv loading.

## Request flow

1. React presents sign-in, registration or an ephemeral guest workspace. A password has 10–128 characters. Account handles use 3–32 letters, digits or underscores and are case-insensitive. No shared demo login or reset mailbox exists.
2. The public release prepares a Web Worker on the login page. The worker reads the compressed graph and runtime, validates parameters, then keeps the model session warm. Older browsers may require a main-thread fallback. The local app instead posts image bytes to FastAPI on loopback and uses ONNX Runtime CPU.
3. Input handling includes format and dimension checks, EXIF orientation, white alpha compositing, 224 × 224 antialiased bilinear resizing, RGB channel normalization and one model pass. Low light or lack of detail, low confidence and the scope gate trigger review. Confidence below 50% or an exclusion shows Unknown. Other scores below 80% are pending.
4. Batch requests are sequential and cancellable between items. The camera checks one frame at a time, adapting the delay to device speed. It uses appearance and box overlap to suppress duplicates. Switching tabs stops the camera or pauses a clip. Camera and video history are opt-in. See the [camera guide](VISION.md).
5. Signed-in scans persist as metadata. Source images and filenames are excluded. The browser keeps a rolling preview cache in memory. Review labels are kept separately from original predictions. Deletion removes associated feedback. A guest session ends on sign-out or reload. Reports use selected rows. The assistant is rule-based and runs locally. Estimate weights use an editable mass per candidate and cannot establish diversion or carbon savings.

## API

Interactive local docs are available at [the OpenAPI interface](http://127.0.0.1:8001/docs). Use a cookie jar. The public worker also requires the X-EcoSort header with value 4 on all writes.

| Route | Purpose |
|---|---|
| POST /api/register or /api/login | JSON username and password. Creates a 24-hour HttpOnly session. |
| GET /api/session | Current username or null |
| POST /api/logout | Invalidate the session |
| DELETE /api/account | Delete the authenticated account and its history |
| GET /api/history | Latest 1,000 owner records, with offset pagination |
| PUT /api/history/{id} | JSON label. A repeat review returns 409. |
| DELETE /api/history/{id} or /api/history | Delete an item or all records for the current user |
| POST /api/predict | Local only. Raw image body. Use save=false for a guest. Source may be upload, batch, camera, scene or sample. |
| GET /api/health, /api/evaluation, /api/history.csv | Local model health, evaluation JSON and authenticated export |
| POST /api/history | Hosted only. Validates and saves client-computed score metadata for the session owner. |
| GET /evaluation.json | Public model report. Browser CSV and PDF exports run on demand. |

The hosted database uses D1. The local edition has an accounts database and a separate SQLite file per generated user ID. Both use salted scrypt password verification and hashed session tokens. Public cookies are Secure. Guest inference does not need a session. The old shared SQLite file is left untouched because it has no verified owner. Back up the whole data directory before moving installations. Hosted scores are supplied by the browser and are not attested measurements. Do not use them for financial rewards, enforcement or unsupervised retraining.

## Build and deploy

For a Netlify address with username and password accounts, see [Publish EcoSort on Netlify](NETLIFY.md).

The React source compiles with Node 22.12 or newer, `npm ci`, then `npm run build`. The ready-to-use compiled files are included. Keep the JS filename in the build script and HTML entry point in sync when changing versions. Plain static hosting supports guest use only.

For a portable Workers deployment with accounts, use the adapter in `hosting/`. The hosted product uses the same API route through Vinext. The portable adapter delegates other requests to the static asset binding.

1. Run `npm ci` and `npm run build` at the root. Enter `hosting` and run `npm install`.
2. Run `npx wrangler login`, then `npx wrangler d1 create ecosort`. Set your database ID in wrangler.toml and use your own Worker name.
3. Run `npx wrangler d1 migrations apply ecosort --local` and `npm start`. Verify registrations and account isolation.
4. Run `npx wrangler d1 migrations apply ecosort --remote` and `npm run deploy`. Check the generated HTTPS address and test guest and account paths. Keep database IDs, credentials and development state out of Git.

To integrate into the existing GitHub repository, start from its latest main revision and create `ecosort-upgrade`. Extract the GitHub ZIP into a separate folder. Copy project files into the branch, including hidden configuration directories, leaving the clone's .git directory intact. Retire the old static directory, ui.jsx, browser-ui.jsx and preview.png after confirming no personal changes exist there. Check `git diff --stat`, run validation, push the upgrade branch and review the pull request before merging. The original deployment is independent of this branch.

## Troubleshooting

- If Python is missing, verify `py -3.12 --version`. For a busy port use `python -m uvicorn app:app --host 127.0.0.1 --port 8002`.
- If the first load stalls, verify network access and WebAssembly support, then reload. Never launch the HTML using a file URL.
- For camera trouble use localhost or HTTPS, grant access, close competing apps and retry. Choose JPEG when a phone exports HEIC.
- Camera and upload history have separate controls. Browser and Windows accounts are independent. Guest history cannot be restored.
- For a questionable result, isolate the object, change the viewing angle and lighting, and use the correction screen. Check the local collection rules before disposal.
