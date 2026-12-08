#!/usr/bin/env bash
set -euo pipefail

# Grants current signed-in user Key Vault data-plane access to a vault.
# Usage: ./tools/kv-grant-access.sh <vault-name> [subscription-id-or-name]
# - If RBAC is enabled on the vault, assigns "Key Vault Secrets Officer" at vault scope.
# - If RBAC is disabled, sets an access policy with secret permissions.

if [ $# -lt 1 ]; then
  echo "Usage: $0 <vault-name> [subscription-id-or-name]" 1>&2
  exit 1
fi
VAULT_NAME="$1"
SUB_INPUT="${2:-}"

if ! command -v az >/dev/null 2>&1; then
  echo "Azure CLI (az) not found. Install with: brew install azure-cli" 1>&2
  exit 1
fi

az account show >/dev/null 2>&1 || az login >/dev/null

if [ -n "$SUB_INPUT" ]; then
  az account set --subscription "$SUB_INPUT"
fi

USER_OID=$(az ad signed-in-user show --query id -o tsv)
VAULT_ID=$(az keyvault show -n "$VAULT_NAME" --query id -o tsv)
RBAC=$(az keyvault show -n "$VAULT_NAME" --query properties.enableRbacAuthorization -o tsv || echo false)

if [ "$RBAC" = "true" ]; then
  echo "Vault is RBAC-enabled. Assigning role at scope $VAULT_ID ..."
  az role assignment create \
    --assignee-object-id "$USER_OID" \
    --assignee-principal-type User \
    --role "Key Vault Secrets Officer" \
    --scope "$VAULT_ID" >/dev/null || true
else
  echo "Vault uses access policies. Granting secret perms via access policy ..."
  az keyvault set-policy \
    -n "$VAULT_NAME" \
    --secret-permissions get list set delete \
    --object-id "$USER_OID" >/dev/null || true
fi

echo "Granted access for object id: $USER_OID on vault: $VAULT_NAME"
echo "Note: RBAC propagation can take 1-3 minutes."
