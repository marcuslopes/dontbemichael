import express from 'express';
import { runOnce, type RunInput } from './runner';
import { loadServerConfig } from '../shared/serverConfig';

const cfg = loadServerConfig();
const app = express();
app.use(express.json({ limit: '1mb' }));

// Minimal HTML status + playground
app.get('/', (_req, res) => {
  res.type('html').send(`<!doctype html>
  <html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Don't Be Michael — Headless API</title>
    <style>
      body{font-family:ui-sans-serif,system-ui,-apple-system,Segoe UI,Roboto,Inter,Helvetica,Arial,sans-serif;line-height:1.4;margin:2rem;max-width:920px}
      h1{margin:0 0 0.5rem}
      .muted{color:#666}
      textarea{width:100%;min-height:120px;padding:0.75rem;font:inherit}
      button{padding:0.5rem 0.9rem;font:inherit}
      pre{background:#0b1020;color:#e6f0ff;padding:1rem;overflow:auto;border-radius:6px}
      .row{display:flex;gap:1rem;flex-wrap:wrap}
      .card{border:1px solid #ddd;padding:1rem;border-radius:8px}
    </style>
  </head>
  <body>
    <h1>Headless API</h1>
    <p class="muted">Health: <code>/health</code> · Run: <code>POST /run</code></p>
    <div class="row">
      <div class="card" style="flex:2 1 520px">
        <h3>Try it</h3>
        <textarea id="task" placeholder="Describe a task... e.g., Say hi"></textarea>
        <div style="margin:0.5rem 0">
          <label>Agent (optional): <input id="agent" placeholder="default" /></label>
        </div>
        <button id="go">Run</button>
        <div id="out" style="margin-top:1rem;display:none">
          <h4>Response</h4>
          <pre id="resp"></pre>
        </div>
      </div>
      <div class="card" style="flex:1 1 280px">
        <h3>Config</h3>
        <ul>
          <li>Provider: <code>${cfg.provider}</code></li>
          <li>Model: <code>${cfg.model}</code></li>
          <li>Port: <code>${cfg.server.port}</code></li>
        </ul>
        <p class="muted">OPENAI_* must be set when provider = <code>openai</code>.</p>
      </div>
    </div>
    <script>
      const go = document.getElementById('go');
      const taskEl = document.getElementById('task');
      const agentEl = document.getElementById('agent');
      const out = document.getElementById('out');
      const resp = document.getElementById('resp');
      go.addEventListener('click', async () => {
        const body = { task: taskEl.value, agent: agentEl.value || undefined };
        resp.textContent = '…running'; out.style.display='block';
        try {
          const r = await fetch('/run', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
          const text = await r.text();
          resp.textContent = text;
        } catch (e) {
          resp.textContent = String(e);
        }
      });
    </script>
  </body>
  </html>`);
});

// Basic health
app.get('/health', (_req, res) => res.status(200).send('ok'));

// Diagnostics (no secrets)
app.get('/diag', async (_req, res) => {
  const info: any = {
    provider: cfg.provider,
    model: cfg.model,
    server: cfg.server,
    openai: {
      apiKeyPresent: Boolean(cfg.openai.apiKey),
      baseURL: cfg.openai.baseURL || null,
      organization: cfg.openai.organization || null,
      maxRetries: cfg.openai.maxRetries,
      timeoutMs: cfg.openai.timeoutMs
    }
  };
  // Try reachability of baseURL (401/403/404 imply reachable)
  if (cfg.provider === 'openai' && cfg.openai.baseURL) {
    try {
      const u = cfg.openai.baseURL.replace(/\/$/, '') + '/models';
      const r = await fetch(u, { headers: { Authorization: `Bearer ${cfg.openai.apiKey || 'redacted'}` } } as any);
      info.reach = { url: u, status: r.status, ok: r.ok };
    } catch (e: any) {
      info.reach = { url: cfg.openai.baseURL, error: e?.message || String(e) };
    }
  }
  res.json(info);
});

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
    res.status(status).json({ error: err?.message ?? 'run failed', code: err?.code, status: err?.status });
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
