# EcoSort Review API

A small Python service for reviewing uncertain predictions. Submit a class and a confidence score, keep or correct the prediction, and see how many reviews changed the original label.

This AI-assisted learning project uses simulated data. It runs independently of the EcoSort image classifier. It contains no trained model, image uploads or evaluation dataset.

## First run in VS Code

[Follow two predictions in the debugger](DEBUGGING.md) with the Python interpreter and Microsoft’s Python and Python Debugger extensions. The first example runs without installing any project packages. The next steps run the API tests and the web app.

## Try it on Windows

Install Python 3.12 with the Python launcher. Extract the project folder. Open that folder in File Explorer, type `powershell` in the address bar and press Enter. Run each line in order.

```powershell
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m unittest -v
.\.venv\Scripts\python.exe app.py
```

Open [the review screen](http://127.0.0.1:8000/) or [the API documentation](http://127.0.0.1:8000/docs). Press Ctrl+C in the terminal to stop the server.

## Try it on macOS or Linux

```sh
python3 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
.venv/bin/python -m unittest -v
.venv/bin/python app.py
```

## Two examples

| Action | What to look for |
| --- | --- |
| Submit class 4 with confidence 0.62 | It appears in the review queue. Change it to class 0 and confirm. Both Reviewed and Corrected increase by one. |
| Submit class 0 with confidence 0.80 | The service accepts it immediately. Class 0 is valid and 0.80 is the first score it accepts automatically. |

The threshold is a sample policy for individual predictions. It does not measure model accuracy.

## How it works

The browser sends JSON requests to FastAPI. Pydantic checks that class IDs are integers from 0 through 5 and that confidence lies between 0 and 1. SQLite stores the initial class and the final decision separately, so a correction preserves the original prediction.

| Route | Purpose |
| --- | --- |
| `POST /predictions` | Store a prediction. Scores below 0.80 enter the review queue. |
| `GET /reviews?limit=25` | List pending items in arrival order. |
| `PUT /reviews/{number}` | Confirm or correct a pending prediction. |
| `GET /summary` | Count accepted, pending, reviewed and corrected predictions. |

An update can only change a pending row. A second review returns HTTP 409, a missing ID returns 404 and an invalid request body returns 422.

## Tests and local data

The tests use a temporary database. They cover score boundaries, invalid inputs, class zero, duplicate submissions to the review endpoint, queue ordering, summary counts and persistence.

The local server saves demo data in `demo.sqlite3`. To start fresh, stop the server and rename that file. This demo has no login system. Keep it on your computer and use sample data only.
