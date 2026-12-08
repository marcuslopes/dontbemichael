# syntax=docker/dockerfile:1.7

# Build expects out/server to exist (run `npm run build:server` before docker build)
ARG NODE_VERSION=22-alpine

FROM node:${NODE_VERSION}
WORKDIR /app
ENV NODE_ENV=production

# Copy built server output and shared runtime-only code
COPY out/server ./out/server
COPY src/shared ./src/shared

# Minimal runtime dependencies only (avoid native modules like node-pty)
RUN printf '{\n  "name": "dbm-headless-server",\n  "private": true,\n  "type": "commonjs",\n  "dependencies": { "express": "^4.21.1", "openai": "^7.71.0" }\n}\n' > package.json \
 && npm install --no-audit --no-fund

# Non-root user
RUN addgroup -S nodegrp && adduser -S nodeusr -G nodegrp
USER nodeusr

EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=3s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:3000/health',{cache:'no-store'}).then(r=>{if(r.ok)process.exit(0);process.exit(1)}).catch(()=>process.exit(1))"

CMD ["node", "out/server/server/index.js"]
