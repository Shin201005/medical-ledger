FROM python:3.11-slim-bookworm
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends build-essential cmake libopenblas-dev libglib2.0-0 && rm -rf /var/lib/apt/lists/*
COPY ai_medical_service/requirements.txt .
RUN pip install --no-cache-dir torch torchvision \
    --index-url https://download.pytorch.org/whl/cpu

RUN pip install --no-cache-dir -r requirements.txt
COPY ai_medical_service .
RUN useradd -m medical && mkdir -p /models && chown medical:medical /models
USER medical
CMD ["uvicorn","main:app","--host","0.0.0.0","--port","8000","--no-access-log"]
