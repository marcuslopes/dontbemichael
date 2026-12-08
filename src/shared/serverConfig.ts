export type HeadlessProvider = 'anthropic' | 'openai';

export interface ServerConfig {
  provider: HeadlessProvider;
  model: string;
  openai: {
    apiKey: string;
    baseURL?: string;
    organization?: string;
    maxRetries: number;
    timeoutMs: number;
  };
  server: {
    port: number;
    requestTimeoutMs: number;
  };
}

function num(env: string | undefined, fallback: number): number {
  const n = Number(env);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

function merge<T>(base: T, override: Partial<T> | undefined): T {
  return Object.assign({}, base, override);
}

export function loadServerConfig(): ServerConfig {
  const base: ServerConfig = {
    provider: (process.env.PROVIDER ?? 'anthropic').toLowerCase() as HeadlessProvider,
    model: process.env.MODEL ?? 'gpt-4o-mini',
    openai: {
      apiKey: process.env.OPENAI_API_KEY ?? '',
      baseURL: process.env.OPENAI_BASE_URL,
      organization: process.env.OPENAI_ORG,
      maxRetries: num(process.env.OPENAI_MAX_RETRIES, 3),
      timeoutMs: num(process.env.OPENAI_TIMEOUT_MS, 45_000)
    },
    server: {
      port: num(process.env.PORT, 3000),
      requestTimeoutMs: num(process.env.REQUEST_TIMEOUT_MS, 60_000)
    }
  };

  const cfgPath = process.env.DBM_SERVER_CONFIG;
  if (!cfgPath) return base;
  try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const fileCfg = require(cfgPath);
    // Shallow merge at top level; nested objects can be partially overridden.
    const merged: ServerConfig = {
      ...base,
      ...fileCfg,
      openai: merge(base.openai, fileCfg?.openai),
      server: merge(base.server, fileCfg?.server)
    };
    return merged;
  } catch {
    return base;
  }
}
