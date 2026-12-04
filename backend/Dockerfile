FROM python:3.12-slim

WORKDIR /app

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PATH="/opt/venv/bin:$PATH"

RUN addgroup --system app \
    && adduser --system --ingroup app app \
    && python -m venv /opt/venv \
    && mkdir -p /app/uploads \
    && chown -R app:app /app /opt/venv

USER app

COPY --chown=app:app requirements.txt .
RUN python -m pip install --no-cache-dir -r requirements.txt

COPY --chown=app:app src ./src

EXPOSE 8000

HEALTHCHECK --interval=10s --timeout=5s --start-period=10s --retries=3 \
    CMD python -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8000/health', timeout=3)" || exit 1

CMD ["uvicorn", "src.main:app", "--host", "0.0.0.0", "--port", "8000"]
