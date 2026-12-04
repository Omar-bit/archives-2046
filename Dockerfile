# The museum AI service: the generation module and its internal HTTP API.
# The model is not in this image; Ollama serves it from its own volume.
FROM python:3.12-slim@sha256:191083cdf6c7bda8c76158983163ead5d5cf7b77cf3033e805bb0f5296f51b4b

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1 \
    PYTHONPATH=/app/src
WORKDIR /app

# Exact versions with hashes. Regenerate with the command in the README.
COPY requirements.lock ./
RUN pip install --require-hashes -r requirements.lock

COPY src ./src
COPY scripts/offline_check.py ./scripts/
RUN python -m compileall -q src && useradd --uid 10001 --no-create-home app
USER 10001

EXPOSE 8000
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD ["python", "-c", "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8000/health', timeout=3)"]

# One worker: the cache and the model queue are in memory. Exec form, so that
# SIGTERM reaches Uvicorn and requests in progress can finish.
CMD ["python", "-m", "uvicorn", "museum_llm.api:app", "--host", "0.0.0.0", "--port", "8000", \
     "--no-access-log", "--timeout-graceful-shutdown", "30"]
