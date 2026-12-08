import express from 'express';
import { runOnce, type RunInput } from './runner';
import { loadServerConfig } from '../shared/serverConfig';

const cfg = loadServerConfig();
const app = express();
app.use(express.json({ limit: '1mb' }));

// Basic health
app.get('/health', (_req, res) => res.status(200).send('ok'));

// Single-shot run
app.post('/run', async (req, res) => {
  const abort = new AbortController();
  const to = setTimeout(() => abort.abort(), cfg.server.requestTimeoutMs);
  try {
    const body = req.body as RunInput;
    if (!body || typeof body.task !== 'string' || body.task.trim().length === 0) {
      return res.status(400).json({ error: 'Invalid body: { task: string, agent?: string }' });
    }
    const out = await runOnce(body);
    res.json(out);
  } catch (err: any) {
    const status = err?.retryable ? 429 : 500;
    res.status(status).json({ error: err?.message ?? 'run failed' });
  } finally {
    clearTimeout(to);
  }
});

const server = app.listen(cfg.server.port, () => {
  // eslint-disable-next-line no-console
  console.log(`[server] listening on :${cfg.server.port}`);
});

function shutdown(sig: string) {
  // eslint-disable-next-line no-console
  console.log(`[server] ${sig} received, shutting down`);
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(1), 10_000).unref();
}
process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
