# Your first VS Code debugging session

A breakpoint is a place where you ask the program to pause. You can check the values it is using before it moves on. This first exercise runs the same decision function as the API and uses only Python's standard library.

## 1. Open the project

1. Unzip the download. In VS Code, choose **File > Open Folder**. Open the folder containing `app.py`, `review_policy.py` and the `.vscode` folder together. Opening only one Python file skips the launch configurations.
2. Install Python 3.12 if you need it. In Extensions (Ctrl+Shift+X), install **Python** and **Python Debugger** from Microsoft if they are missing.
3. Press Ctrl+Shift+P, run **Python: Select Interpreter** and select Python 3.12. Only open a workspace in trusted mode if you trust the files.
4. Open `review_policy.py`. Click in the margin to the left of line 8. A red dot should appear beside `review = confidence < THRESHOLD`.

## 2. Inspect two scores

Open **Run and Debug** (Ctrl+Shift+D). Select **1. Two predictions** and press F5. On a laptop where the keys control volume or brightness, use the on-screen Start, Step Over and Continue buttons.

| Action | What to look for |
| --- | --- |
| Wait at the red dot | The yellow line is about to run. Hover over `confidence` and `THRESHOLD`. You should see 0.62 and 0.80. |
| Press F10 once | The line runs. Look in Variables for `review = True`. |
| Press F5 | The same line pauses for the second score, 0.80. Predict the answer before you step. |
| Press F10 once | `review = False`. A score equal to the threshold is accepted. |
| Press F5 | The terminal prints both decisions and the program exits. |

Expected output

```text
Score 0.62 -> pending
Score 0.80 -> accepted
```

Click the red dot again to remove the breakpoint before running all the tests.

## 3. Run the actual API tests

The next two configurations use FastAPI and SQLite. Use the setup instructions in [README.md](README.md) to create the virtual environment and install the requirements. On Windows the first two PowerShell commands under **Try it on Windows** are enough. Then use **Python: Select Interpreter** to choose the interpreter in `.venv`. If it is missing from the list, choose **Enter interpreter path** and select `.venv/Scripts/python.exe` on Windows or `.venv/bin/python` on Linux and macOS.

Run **2. API tests**. Wait for `Ran 14 tests` and `OK`. Each test uses temporary storage, so it will not change your practice app's saved predictions.

## 4. Find and fix a practice bug

Once the tests pass, change only the comparison on line 8 from `<` to `<=` and save. This is an intentional exercise in your local copy. Run **2. API tests** again. Look for `test_exact_threshold` in the failure report.

Run **1. Two predictions** again. Why did 0.80 enter the queue? The equals sign now includes scores exactly on the threshold. Restore `<`, save and rerun the tests. All 14 should pass. Leave the correct version in your project.

## 5. Follow a browser request

Run **3. Local web app** and visit [the local review page](http://127.0.0.1:8000/) in your browser. Put the breakpoint back on line 8. Submit class 4 at 0.62. The page will wait while VS Code is paused. Press F10 and F5. The row should now be pending. Confirm class 0 to see Reviewed and Corrected both increase. Use Shift+F5 to stop the server.

## Quick fixes

- **No launch options** — Open the folder that contains `.vscode` and check that Python Debugger is enabled.
- **No module named fastapi** — Select the project virtual environment. Check that the install command finished successfully.
- **The browser never finishes loading** — Check for a paused breakpoint and press F5.
- **Port 8000 is in use** — Stop an earlier copy of this app before starting a new one.

## Before GitHub

Check that the original comparison is restored, rerun the tests and review the files. The virtual environment, database, environment variables and any private keys should stay local. The GitHub upload is a separate step.
