import { readFile } from 'node:fs/promises';
import path from 'node:path';

async function loadLocalEnv() {
  const envPath = path.resolve('.env.local');
  const content = await readFile(envPath, 'utf8');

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

    if (key) {
      process.env[key] = value;
    }
  }
}

function summarizeRows(rows) {
  return {
    rows: rows.length,
    columns: Object.keys(rows[0] || {}),
  };
}

try {
  await loadLocalEnv();

  const { getMembers, getRequests, getSchedule } = await import('../lib/sheets.js');
  const [members, schedule, requests] = await Promise.all([
    getMembers(),
    getSchedule(),
    getRequests(),
  ]);

  console.log(
    JSON.stringify(
      {
        members: summarizeRows(members),
        schedule: summarizeRows(schedule),
        requests: summarizeRows(requests),
      },
      null,
      2
    )
  );
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
