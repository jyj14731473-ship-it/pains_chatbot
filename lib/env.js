import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';

let loaded = false;

export function loadLocalEnv() {
  if (loaded) {
    return;
  }

  loaded = true;

  if (process.env.VERCEL && process.env.NODE_ENV === 'production') {
    return;
  }

  const envPath = path.resolve(process.cwd(), '.env.local');

  if (!existsSync(envPath)) {
    return;
  }

  const content = readFileSync(envPath, 'utf8');

  for (const line of content.split(/\r?\n/)) {
    if (!line || line.trim().startsWith('#')) {
      continue;
    }

    const separatorIndex = line.indexOf('=');

    if (separatorIndex === -1) {
      continue;
    }

    const key = line.slice(0, separatorIndex).trim();
    const value = line.slice(separatorIndex + 1);

    if (key && !process.env[key]) {
      process.env[key] = value;
    }
  }
}
