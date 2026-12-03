import path from 'node:path';
import { fileURLToPath } from 'node:url';

const serverRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const isProd = process.env.NODE_ENV === 'production';
const jwtSecret = process.env.JWT_SECRET ?? '';
if (!jwtSecret || jwtSecret === 'change-me-to-a-long-random-string') {
  if (isProd) throw new Error('JWT_SECRET must be set to a long random string in production.');
  console.warn('[config] JWT_SECRET is not set — using an insecure development secret.');
}

export const config = {
  isProd,
  port: Number(process.env.PORT ?? 4000),
  jwtSecret: jwtSecret || 'dev-only-insecure-secret',
  databasePath: path.resolve(serverRoot, process.env.DATABASE_PATH ?? './data/corporate-translator.db'),
  clientDist: path.resolve(serverRoot, '../client/dist'),
  ai: {
    apiKey: process.env.OPENCODE_API_KEY ?? '',
    baseUrl: (process.env.OPENCODE_BASE_URL ?? 'https://opencode.ai/inference/go/v1').replace(/\/+$/, ''),
    model: process.env.OPENCODE_MODEL ?? 'kimi-k3',
    timeoutMs: Number(process.env.OPENCODE_TIMEOUT_MS ?? 45000),
  },
};
