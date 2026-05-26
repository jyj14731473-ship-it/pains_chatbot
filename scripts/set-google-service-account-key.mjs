import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';

const ENV_FILE = '.env.local';
const KEY_NAME = 'GOOGLE_SERVICE_ACCOUNT_KEY';

function printUsage() {
  console.error(`Usage: npm run set-google-key -- <service-account-key.json>`);
}

function validateCredentials(credentials) {
  const requiredFields = ['type', 'project_id', 'private_key', 'client_email'];
  const missingFields = requiredFields.filter((field) => !credentials[field]);

  if (missingFields.length > 0) {
    throw new Error(`서비스 계정 JSON에 필수 필드가 없습니다: ${missingFields.join(', ')}`);
  }

  if (credentials.type !== 'service_account') {
    throw new Error('서비스 계정 JSON의 type은 service_account여야 합니다.');
  }
}

function updateEnvContent(content, key, value) {
  const lines = content.split(/\r?\n/);
  const nextLine = `${key}=${value}`;
  let replaced = false;
  const nextLines = lines.map((line) => {
    if (line.startsWith(`${key}=`)) {
      replaced = true;

      return nextLine;
    }

    return line;
  });

  if (!replaced) {
    if (nextLines.length > 0 && nextLines[nextLines.length - 1] !== '') {
      nextLines.push('');
    }

    nextLines.push(nextLine);
  }

  return nextLines.join('\n').replace(/\n{3,}$/g, '\n\n');
}

async function main() {
  const keyPath = process.argv[2];

  if (!keyPath) {
    printUsage();
    process.exitCode = 1;

    return;
  }

  const resolvedKeyPath = path.resolve(keyPath);
  const rawCredentials = await readFile(resolvedKeyPath, 'utf8');
  const credentials = JSON.parse(rawCredentials);
  validateCredentials(credentials);

  const envPath = path.resolve(ENV_FILE);
  let envContent = '';

  try {
    envContent = await readFile(envPath, 'utf8');
  } catch (error) {
    if (error.code !== 'ENOENT') {
      throw error;
    }
  }

  const serializedCredentials = JSON.stringify(credentials);
  const nextEnvContent = updateEnvContent(envContent, KEY_NAME, serializedCredentials);
  await writeFile(envPath, nextEnvContent, 'utf8');

  console.log(`${KEY_NAME} updated in ${ENV_FILE}`);
  console.log(`client_email: ${credentials.client_email}`);
  console.log('Google Sheet 공유 권한에 위 client_email을 Editor로 추가하세요.');
}

try {
  await main();
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
