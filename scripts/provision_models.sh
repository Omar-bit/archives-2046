#!/bin/sh
# Download the local model. Run once, while internet access is available.
#   ./scripts/provision_models.sh [model ...]
set -eu

if [ "$#" -eq 0 ]; then
  set -- "${MUSEUM_LLM_LOCAL_MODEL:-qwen3:4b-instruct-2507-q4_K_M}"
fi

for model in "$@"; do
  echo "pulling $model"
  ollama pull "$model"
  ollama show "$model" >/dev/null
done
echo "done. Models are stored in \${OLLAMA_MODELS:-~/.ollama/models}."
