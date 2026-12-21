"""Local photo classification and human review. The database stores no photos."""
import json
import sqlite3
import webbrowser
from contextlib import closing
from functools import lru_cache
from threading import Timer
from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel
from PIL import Image
from starlette.concurrency import run_in_threadpool
from starlette.middleware.trustedhost import TrustedHostMiddleware
from classifier import ROOT, LABELS, engine, predict

app = FastAPI(title='EcoSort', version='1.0')
app.add_middleware(TrustedHostMiddleware,allowed_hosts=['localhost','127.0.0.1','testserver'])
app.mount('/assets',StaticFiles(directory=ROOT/'static'),name='assets')
app.mount('/samples',StaticFiles(directory=ROOT/'samples'),name='samples')
DB = ROOT / 'history.sqlite3'
LIMIT = 8*1024*1024
THRESHOLD = 0.80
model = lru_cache(maxsize=1)(engine)


def needs_review(confidence):
    return confidence < THRESHOLD


def connect():
    db = sqlite3.connect(DB,timeout=10)
    db.row_factory = sqlite3.Row
    db.execute("""CREATE TABLE IF NOT EXISTS predictions (
       id INTEGER PRIMARY KEY, label TEXT NOT NULL, score REAL NOT NULL,
       decision TEXT NOT NULL, confirmed TEXT, created TEXT DEFAULT CURRENT_TIMESTAMP)""")
    return db


@app.get('/',include_in_schema=False)
def home():
    return FileResponse(ROOT/'static/index.html')


@app.get('/api/evaluation')
def evaluation():
    return json.loads((ROOT/'model/evaluation.json').read_text())


@app.get('/api/history')
def history():
    with closing(connect()) as db:
        rows = db.execute('SELECT * FROM predictions ORDER BY id DESC LIMIT 20')
        return [dict(r) for r in rows]


def classify(raw):
    try:
        scores = predict(model(),raw)
    except (OSError,ValueError,Image.DecompressionBombError,SyntaxError) as exc:
        raise HTTPException(400,'Use a readable JPEG, PNG or WebP (32 px to 16 MP).') from exc
    label = max(scores,key=scores.get)
    score = scores[label]
    decision = 'pending' if needs_review(score) else 'accepted'
    with closing(connect()) as db, db:
        row = db.execute('INSERT INTO predictions(label,score,decision) VALUES(?,?,?)',
                         (label,score,decision))
        return dict(id=row.lastrowid,label=label,score=score,scores=scores,decision=decision)


@app.post('/api/predict',openapi_extra={'requestBody':{'required':True,'content':{
    'application/octet-stream':{'schema':{'type':'string','format':'binary'}}}}})
async def classify_image(request: Request):
    """Send the binary contents of one JPEG, PNG or WebP file."""
    raw = bytearray()
    async for chunk in request.stream():
        if len(raw)+len(chunk)>LIMIT:
            raise HTTPException(413,'Choose a file up to 8 MB.')
        raw.extend(chunk)
    return await run_in_threadpool(classify,bytes(raw))


class Review(BaseModel):
    label: str


@app.put('/api/history/{item_id}')
def review(item_id:int, body: Review):
    if body.label not in LABELS:
        raise HTTPException(422,'Unknown category.')
    with closing(connect()) as db, db:
        cursor = db.execute("""UPDATE predictions SET confirmed=?, decision='reviewed'
                             WHERE id=? AND confirmed IS NULL""",(body.label,item_id))
        row = db.execute('SELECT * FROM predictions WHERE id=?',(item_id,)).fetchone()
        if row is None:
            raise HTTPException(404,'Prediction not found.')
        if cursor.rowcount != 1:
            raise HTTPException(409,'Already reviewed.')
        return dict(row)


if __name__=='__main__':
    import uvicorn
    print('Open http://127.0.0.1:8001 in your browser. Press Ctrl+C to stop.')
    model()
    Timer(1.5,webbrowser.open,args=('http://127.0.0.1:8001',)).start()
    uvicorn.run(app,host='127.0.0.1',port=8001)
