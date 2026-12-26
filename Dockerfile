FROM python:3.12-slim
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt && useradd --system --create-home eco && mkdir /data && chown eco /data
COPY app.py classifier.py storage.py accounts.py ./
COPY model/ model/
COPY docs/ docs/
COPY samples/ samples/
USER eco
ENV ECOSORT_DB=/data/history.sqlite3
VOLUME ["/data"]
EXPOSE 8001
CMD ["python","-m","uvicorn","app:app","--host","0.0.0.0","--port","8001"]
