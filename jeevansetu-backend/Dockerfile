FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1

WORKDIR /app

<<<<<<< HEAD
# Install system dependencies for building/runtime
RUN apt-get update && apt-get install -y --no-install-recommends \
    curl \
    && rm -rf /var/lib/apt/lists/*

COPY requirements.txt .
RUN pip install --upgrade pip && pip install -r requirements.txt

COPY . .

RUN mkdir -p /app/uploads && useradd --create-home appuser && chown -R appuser:appuser /app
=======
COPY requirements.txt ./
RUN pip install --upgrade pip && pip install -r requirements.txt

COPY alembic.ini pyproject.toml ./
COPY migrations ./migrations
COPY app ./app

RUN adduser --disabled-password --gecos "" appuser && chown -R appuser:appuser /app
>>>>>>> 2c62101e3b139eecf475a0716f793db2cec9520f
USER appuser

EXPOSE 8000

<<<<<<< HEAD
HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
    CMD curl -f http://localhost:8000/health || exit 1

# Run Alembic migrations then start Uvicorn (use --workers or Gunicorn in multi-core prod)
CMD ["sh", "-c", "alembic upgrade head && uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000}"]
=======
CMD ["sh", "-c", "alembic upgrade head && uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000}"]

>>>>>>> 2c62101e3b139eecf475a0716f793db2cec9520f
