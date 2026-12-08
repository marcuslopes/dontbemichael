# OpenAI Foundry provider + headless service

Configuration
- Env vars (local):
  - PROVIDER=openai | anthropic (headless currently supports openai)
  - MODEL=gpt-4o-mini (example)
  - OPENAI_API_KEY=...
  - OPENAI_BASE_URL=https://<your-foundry-endpoint>
  - OPENAI_ORG=<optional>
- Azure: store OPENAI_* in Key Vault; inject via pipeline/runtime.

Local server
```
npm run build:server
npm run start:server
# health
curl -s localhost:3000/health
# single run
curl -s -X POST localhost:3000/run -H 'content-type: application/json' -d '{"task":"Say hi"}'
```

Container
```
docker build -t dbm-server:local .
docker run --rm -p 3000:3000 \
  -e PROVIDER=openai -e MODEL=gpt-4o-mini \
  -e OPENAI_API_KEY=*** -e OPENAI_BASE_URL=https://<foundry> \
  dbm-server:local
```

Azure DevOps pipeline
- azure-pipelines.yml builds the server and builds/pushes an image to ACR.
- Variables (pipeline/library):
  - ACR_NAME, ACR_LOGIN_SERVER, IMAGE_NAME
  - DOCKER_SERVICE_CONNECTION
  - KEYVAULT_NAME (for AzureKeyVault@2)
- Secrets: OPENAI_API_KEY, OPENAI_BASE_URL, OPENAI_ORG

Local: fetch secrets from Azure Key Vault and run
- Helper script: tools/run-server-with-akv.sh
- Usage:
```
# One-time: build image
npm run build:server && docker build -t dbm-server:local .
# Run with Key Vault secrets (reads OPENAI-API-KEY, OPENAI-BASE-URL, OPENAI-ORG)
./tools/run-server-with-akv.sh <your-keyvault-name>
```

References
- OpenAI Node SDK: https://github.com/openai/openai-node
- API reference: https://platform.openai.com/docs/api-reference
