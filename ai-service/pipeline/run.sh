#!/bin/sh
# Start the database, ingest everything, then serve retrieval on 127.0.0.1:8000.
#   ./pipeline/run.sh            # rebuild the data, then serve
#   ./pipeline/run.sh --no-build # serve what is already loaded
set -eu
cd "$(dirname "$0")/.."
PROJECT="$PWD"
PY="$PROJECT/.venv-rag/bin/python"
RETRIEVAL="${RETRIEVAL_REPO:-$PROJECT/../FrugalAI}"
export HF_HUB_OFFLINE=1 TRANSFORMERS_OFFLINE=1

docker compose -f "$RETRIEVAL/docker-compose.yml" -f "$PROJECT/pipeline/compose.override.yml" \
  up -d weaviate
tries=0
until curl -sf http://127.0.0.1:8080/v1/.well-known/ready >/dev/null; do
  tries=$((tries + 1))
  [ "$tries" -lt 60 ] || { echo "Weaviate did not start"; exit 1; }
  sleep 1
done

[ "${1:-}" = "--no-build" ] || "$PY" -m pipeline.build

cd "$RETRIEVAL"
export MODEL_PATH="${MODEL_PATH:-$RETRIEVAL/models/multilingual-e5-small}"
export COLLECTION="${COLLECTION:-MuseumChunk}"
export NPC_POLICY_PATH="$PROJECT/pipeline/build/npc_policies.json"
export MAX_DISTANCE="${MAX_DISTANCE:-0.20}" RESULT_LIMIT="${RESULT_LIMIT:-3}"
exec "$PY" -m uvicorn app.main:app --host 127.0.0.1 --port 8000
