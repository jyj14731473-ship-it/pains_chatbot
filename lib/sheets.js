import { google } from 'googleapis';
import { loadLocalEnv } from './env.js';

loadLocalEnv();

const SHEETS_ID =
  process.env.GOOGLE_SHEETS_ID || '1-kCJGJfKqNTW1D09GdNoL6eyZXUDJO_Ef_EBY0grJNo';
const CACHE_TTL_MS = 5 * 60 * 1000;
const SHEET_NAMES = {
  members: 'Members',
  schedule: 'Schedule',
  requests: 'Requests',
};

const cache = new Map();
let sheetsClientPromise;

function getRequiredEnv(name) {
  const value = process.env[name];

  if (!value) {
    throw new Error(`${name} 환경변수가 설정되지 않았습니다.`);
  }

  return value;
}

function parseServiceAccountKey() {
  const rawKey = getRequiredEnv('GOOGLE_SERVICE_ACCOUNT_KEY');

  try {
    const credentials = JSON.parse(rawKey);

    if (credentials.private_key) {
      credentials.private_key = credentials.private_key.replace(/\\n/g, '\n');
    }

    return credentials;
  } catch (error) {
    throw new Error(`GOOGLE_SERVICE_ACCOUNT_KEY JSON 파싱에 실패했습니다: ${error.message}`);
  }
}

async function createSheetsClient() {
  const auth = new google.auth.GoogleAuth({
    credentials: parseServiceAccountKey(),
    scopes: ['https://www.googleapis.com/auth/spreadsheets.readonly'],
  });
  const authClient = await auth.getClient();

  return google.sheets({ version: 'v4', auth: authClient });
}

async function getSheetsClient() {
  if (!sheetsClientPromise) {
    sheetsClientPromise = createSheetsClient();
  }

  return await sheetsClientPromise;
}

function escapeSheetName(sheetName) {
  return sheetName.replace(/'/g, "''");
}

function normalizeCell(value) {
  if (value === null || value === undefined) {
    return '';
  }

  return String(value).trim();
}

function normalizeHeader(value) {
  const header = normalizeCell(value);
  const columnLabelMatch = header.match(/^[A-Z]+\s*\((.+)\)$/);

  if (columnLabelMatch) {
    return columnLabelMatch[1].trim();
  }

  return header;
}

function rowsToObjects(rows) {
  if (!rows || rows.length === 0) {
    return [];
  }

  const headers = rows[0].map(normalizeHeader);
  const dataRows = rows.slice(1);

  return dataRows
    .filter((row) => row.some((cell) => normalizeCell(cell) !== ''))
    .map((row) => {
      const item = {};

      for (const [index, header] of headers.entries()) {
        if (!header) {
          continue;
        }

        item[header] = normalizeCell(row[index]);
      }

      return item;
    });
}

async function readSheetRows(sheetName) {
  const sheets = await getSheetsClient();
  const range = `'${escapeSheetName(sheetName)}'!A:Z`;
  const response = await sheets.spreadsheets.values.get({
    spreadsheetId: SHEETS_ID,
    range,
  });

  return rowsToObjects(response.data.values || []);
}

async function getCachedRows(sheetName) {
  const now = Date.now();
  const cached = cache.get(sheetName);

  if (cached && now - cached.updatedAt < CACHE_TTL_MS) {
    return cached.rows;
  }

  const rows = await readSheetRows(sheetName);
  cache.set(sheetName, { rows, updatedAt: now });

  return rows;
}

function normalizeStudentId(studentId) {
  return normalizeCell(studentId).replace(/\s/g, '');
}

function normalizeName(name) {
  return normalizeCell(name).replace(/\s/g, '');
}

export async function getMembers() {
  return await getCachedRows(SHEET_NAMES.members);
}

export async function getSchedule() {
  return await getCachedRows(SHEET_NAMES.schedule);
}

export async function getRequests() {
  return await getCachedRows(SHEET_NAMES.requests);
}

export async function findMemberByCredentials(studentId, name) {
  const members = await getMembers();
  const targetStudentId = normalizeStudentId(studentId);
  const targetName = normalizeName(name);

  if (!targetStudentId || !targetName) {
    return null;
  }

  return (
    members.find((member) => {
      return (
        normalizeStudentId(member['학번']) === targetStudentId &&
        normalizeName(member['이름']) === targetName
      );
    }) || null
  );
}

export function clearSheetCache() {
  cache.clear();
}
