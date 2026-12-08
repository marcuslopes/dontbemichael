# syntax=docker/dockerfile:1.7

ARG NODE_VERSION=20-alpine

# --- Builder ---
FROM node:${NODE_VERSION} AS builder
WORKDIR /app
COPY package*.json ./
RUN npm ci --no-audit --no-fund
COPY . .
RUN npm run build:server

# --- Runtime ---
FROM node:${NODE_VERSION} AS runtime
WORKDIR /app
ENV NODE_ENV=production
# Install only runtime deps
COPY package*.json ./
RUN npm ci --omit=dev --no-audit --no-fund
# Copy built server
COPY --from=builder /app/out/server ./out/server
COPY --from=builder /app/src/shared ./src/shared

# Non-root user
RUN addgroup -S nodegrp && adduser -S nodeusr -G nodegrp
USER nodeusr

EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=3s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:3000/health',{cache:'no-store'}).then(r=>{if(r.ok)process.exit(0);process.exit(1)}).catch(()=>process.exit(1))"

CMD ["node", "out/server/index.js"]
