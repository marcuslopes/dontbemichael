#!/usr/bin/env bash
set -euo pipefail

VAULT=${1:-${KEYVAULT_NAME:-}}
if [[ -z "${VAULT}" ]]; then
  echo "Usage: $0 <keyvault-name>  (or set KEYVAULT_NAME)" 1>&2
  exit 1
fi

if ! command -v az >/dev/null 2>&1; then
  echo "Azure CLI (az) not found. Install via Homebrew: brew install azure-cli" 1>&2
  exit 1
fi

if ! az account show >/dev/null 2>&1; then
  echo "Not logged in. Run: az login" 1>&2
  exit 1
fi

API_SECRET_NAME=${OPENAI_API_SECRET_NAME:-OPENAI-API-KEY}
BASE_URL_SECRET_NAME=${OPENAI_BASE_URL_SECRET_NAME:-OPENAI-BASE-URL}
ORG_SECRET_NAME=${OPENAI_ORG_SECRET_NAME:-OPENAI-ORG}

API_KEY=$(az keyvault secret show --vault-name "$VAULT" --name "$API_SECRET_NAME" --query value -o tsv)
BASE_URL=$(az keyvault secret show --vault-name "$VAULT" --name "$BASE_URL_SECRET_NAME" --query value -o tsv)
ORG=$(az keyvault secret show --vault-name "$VAULT" --name "$ORG_SECRET_NAME" --query value -o tsv 2>/dev/null || true)

# Allow explicit override via env if KV value is wrong
if [[ -n "${OPENAI_BASE_URL:-}" ]]; then
  BASE_URL="$OPENAI_BASE_URL"
fi

# Validate base URL (must include host; typically ends with /v1)
if [[ -z "$BASE_URL" || "$BASE_URL" == "http://" || "$BASE_URL" == "https://" ]]; then
  echo "ERROR: OPENAI_BASE_URL is invalid ('$BASE_URL'). Set a full URL like https://<host>/v1" 1>&2
  echo "Fix: az keyvault secret set --vault-name '$VAULT' --name '$BASE_URL_SECRET_NAME' --value 'https://<host>/v1'" 1>&2
  exit 1
fi

MODEL=${MODEL:-gpt-5}

# Ensure image exists
if ! docker image inspect dbm-server:local >/dev/null 2>&1; then
  echo "Docker image dbm-server:local not found. Build first: npm run build:server && docker build -t dbm-server:local ." 1>&2
  exit 1
fi

# Restart container
(docker rm -f dbm-server >/dev/null 2>&1 || true)

docker run --rm -d --name dbm-server -p 3000:3000 \
  -e PROVIDER=openai -e MODEL="$MODEL" \
  -e OPENAI_API_KEY="$API_KEY" -e OPENAI_BASE_URL="$BASE_URL" ${ORG:+-e OPENAI_ORG="$ORG"} \
  dbm-server:local >/dev/null

# Wait for health
for i in $(seq 1 30); do
  code=$(curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:3000/health || true)
  if [[ "$code" == "200" ]]; then
    echo "Server running: http://127.0.0.1:3000/ (health at /health)."
    # Output quick diagnostics
    curl -s http://127.0.0.1:3000/diag || true
    exit 0
  fi
  sleep 0.3
done

echo "Container started but /health did not return 200 in time." 1>&2
exit 1
