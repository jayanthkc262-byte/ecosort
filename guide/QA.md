# Release verification · 25 December 2026

| Check | Result | Evidence |
|---|---|---|
| Original application regression suite | 10 passed before modification | Unchanged test source saved under reports |
| Updated FastAPI and inference | 30 passed in clean Python 3.12 environment | reports/clean-install-tests.txt |
| JavaScript tests | 23 passed | reports/frontend-tests.txt |
| Preserved standalone metadata review exercise | 14 passed | reports/legacy-review-tests.txt |
| WASM and Python | 18 matching labels, review decisions and secondary suggestions | reports/runtime-parity.txt |
| Account API on the deployed domain | Registration, cookie session, private reads and writes, logout, repeat login, persistence, review, deletion and cleanup passed | reports/hosted-account-tests.txt |
| Exported neural graph | Reproduced both held-out confusion matrices | reports/exported.json |

Do not add pre-upgrade tests or repeat runs to current totals. The 30 local tests include the ten original cases, with account setup added and the low-confidence fixture changed to trash because the new model accepts the previous glass sample. The JavaScript tests target application logic. The separate 14-case review exercise is not part of the live inference path.

## Camera release checks

- The exported locator produced matching box counts, coordinates and scores across CPU ONNX Runtime and the browser WebAssembly runtime on 27 inputs, including 19 tuning scenes. A copy of the bottled-water demonstration also occurs in the tuning fixtures. These checks concern runtime agreement only. See reports/locator-parity.txt.
- The material checks used 14 bundled files and four additional labelled test photos of a battery, footwear, mobile phone and circuit board. The supplementary checks suggested the expected review class in those four cases. The aggregate matrix in reports/review-head.json includes failures.
- The public scene demonstration produced five separately selectable plastic bottles. A rectangle drawn over a bottle was scanned independently, and the sample left guest history empty. A final browser check confirmed that redrawing a detected bottle kept five boxes visible. Selecting the third item updated the crop and score. The Model tab exposed separate localization and material results.
- The automated hosted test created and removed two accounts, verified access isolation, persisted a scene suggestion and applied a separate electronics correction. The public web app stores metadata for signed-in users. No unconsented video was collected.
- Camera capture and retake were exercised in a development preview using a controlled MediaStream. This checks browser flow only. A physical camera, flashlight, optical zoom, browser-specific video codecs and the Windows launchers still require device testing.
- The tests below include historical checks from the earlier release. The Playwright scripts are supplied for repeatable UI testing. They were not counted in the Python or JavaScript totals.

## Earlier browser checks

- The public HTTPS page opened without a ChatGPT login. The account screen and guest entry both rendered. The live site ran inference on a held-out batch of nine photographs from the first test row of each target in the manifest. The five automatic decisions matched cardboard, glass, metal, paper and plastic. Miscellaneous trash, food, textile and vegetation required review. The textile was provisionally mislabelled paper. The vegetation suggestion was manually confirmed during QA.
- A mobile-width frame at 390 × 844 was used for account and batch layout checks. Camera unavailability produced a fallback. A controlled canvas video stream was captured with consent to log. A repeated frame was suppressed and Stop released the stream. A physical phone or webcam was not available.
- Verified real report downloads in the preview, including one reviewed CSV record and the model PDF. Inspected the PDF text. Verified the guide on the public release with multiple follow-ups and a subsequent metal scan. Verified dark and light mode switching.
- The hosted account integration test creates disposable test users and uses synthetic scan metadata solely to test permissions. Those records are deleted and excluded from all model metrics.
- The maintained Windows launcher, container, portable Worker adapter, GitHub Actions and Playwright CI specifications were prepared but not run on their respective external platforms. The public D1-backed version was deployed and tested. Local tests ran on Linux. The core scan UI offers English and Kannada. The assistant and some detailed screens remain in English.

## Rerun

From the root in your Python environment run `python -m unittest -v`, `npm ci`, `npm test`, `npm run build` and `python verify_browser.py`. The parity command checks the 14 included fixtures. Add a folder of object*.jpg photos as an optional argument to include external cases. Run `python vision/verify_detector.py` for the item detector. The optional folder for that check accepts scene*.jpg files. The parity test feeds identical decoded pixels to the two runtimes and checks every score with an absolute tolerance of 0.002. Actual phone decoders may differ.

Run `python -m unittest -v` from extras/review-demo for the preserved exercise. Use `npx playwright install chromium` and `npx playwright test` for the standalone UI specifications on a developer machine. The test fixture stream is confined to tests. Run `python tests/cloud_api.py https://YOUR-OWN-TEST-SITE` only against your own deployment. This creates and removes two test accounts.


## EcoSort name and Netlify update

The public login page, browser title, guest recognition result, report and README screenshots now use EcoSort. The existing public site returned Plastic for the sample bottle after publication. The six-class weights were unchanged by the rename. The camera upgrade adds separate detector and review weights.

The 23 JavaScript cases include one integration test running the Netlify handler with the official local Blobs emulator. The test covers sign-in, duplicate usernames, invalid passwords, cross-site requests, isolation, review, logout, deletion and re-registration. The Netlify domain, Windows publishing launcher and live Netlify API have not been verified under an external account.
