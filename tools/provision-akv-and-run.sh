#!/usr/bin/env bash
set -euo pipefail

# Creates an Azure resource group + Key Vault, stores OPENAI_* secrets, then runs the server.
# Inputs (env or args):
#   KV_NAME (required)         - Key Vault name (globally unique)
#   RG_NAME (default: kv-<KV_NAME>)
#   LOCATION (default: canadacentral)
#   OPENAI_API_KEY (required)
#   OPENAI_BASE_URL (required)
#   OPENAI_ORG (optional)
#
# Example:
#   KV_NAME=my-dbm-kv OPENAI_API_KEY=... OPENAI_BASE_URL=https://foundry/... ./tools/provision-akv-and-run.sh

KV_NAME=${KV_NAME:-${1:-}}
if [[ -z "${KV_NAME}" ]]; then
  echo "Set KV_NAME env or pass as first arg." 1>&2
  exit 1
fi
RG_NAME=${RG_NAME:-kv-${KV_NAME}}
LOCATION=${LOCATION:-canadacentral}

need() { test -n "${!1:-}" || { echo "Missing required env: $1" 1>&2; exit 1; }; }
need OPENAI_API_KEY
need OPENAI_BASE_URL

if ! command -v az >/dev/null 2>&1; then
  echo "Azure CLI (az) not found. Install with: brew install azure-cli" 1>&2
  exit 1
fi

az account show >/dev/null 2>&1 || az login >/dev/null

# Create RG + KV (idempotent)
az group create -n "$RG_NAME" -l "$LOCATION" 1>/dev/null
az keyvault create -n "$KV_NAME" -g "$RG_NAME" -l "$LOCATION" --sku standard 1>/dev/null || true

# Ensure caller has data-plane permissions
VAULT_ID=$(az keyvault show -n "$KV_NAME" --query id -o tsv)
RBAC_ENABLED=$(az keyvault show -n "$KV_NAME" --query properties.enableRbacAuthorization -o tsv || echo false)
if [[ "$RBAC_ENABLED" == "true" ]]; then
  # Assign Key Vault Secrets Officer to current signed-in user (requires RBAC perms)
  USER_OID=$(az ad signed-in-user show --query id -o tsv)
  az role assignment create --assignee-object-id "$USER_OID" --assignee-principal-type User \
    --role "Key Vault Secrets Officer" --scope "$VAULT_ID" 1>/dev/null || true
else
  # Access policy mode
  UPN=$(az account show --query user.name -o tsv || true)
  if [[ -n "$UPN" ]]; then
    az keyvault set-policy -n "$KV_NAME" --secret-permissions get list set delete --upn "$UPN" 1>/dev/null || true
  fi
fi
# Allow propagation
sleep 5

# Store secrets (no echo)
az keyvault secret set --vault-name "$KV_NAME" --name OPENAI-API-KEY --value "$OPENAI_API_KEY" 1>/dev/null
az keyvault secret set --vault-name "$KV_NAME" --name OPENAI-BASE-URL --value "$OPENAI_BASE_URL" 1>/dev/null
if [[ -n "${OPENAI_ORG:-}" ]]; then
  az keyvault secret set --vault-name "$KV_NAME" --name OPENAI-ORG --value "$OPENAI_ORG" 1>/dev/null
fi

echo "Key Vault ready: $KV_NAME (RG: $RG_NAME, $LOCATION). Launching server..."
KEYVAULT_NAME="$KV_NAME" "$(dirname "$0")/run-server-with-akv.sh"
