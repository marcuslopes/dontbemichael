import { loadServerConfig } from '../shared/serverConfig';
import { makeOpenAIClient, simpleChat } from '../shared/llm';

export type RunInput = { task: string; agent?: string };
export type RunOutput = { result: string; usage?: unknown };

export async function runOnce(input: RunInput): Promise<RunOutput> {
  const cfg = loadServerConfig();
  if (!input?.task || typeof input.task !== 'string') throw new Error('task is required');

  switch (cfg.provider) {
    case 'openai': {
      if (!cfg.openai.apiKey) throw new Error('OPENAI_API_KEY not set');
      const client = makeOpenAIClient(cfg.openai);
      const { text, usage } = await simpleChat(client, cfg.model, input.task);
      return { result: text, usage };
    }
    case 'anthropic': {
      // Headless Anthropic via API not implemented here; desktop uses Claude Code CLI.
      throw new Error('Provider "anthropic" is not supported in headless mode yet');
    }
    default:
      throw new Error(`Unknown provider: ${cfg.provider}`);
  }
}
