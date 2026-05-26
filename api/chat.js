import OpenAI from 'openai';
import { loadLocalEnv } from '../lib/env.js';
import { findMemberByCredentials, getRequests, getSchedule } from '../lib/sheets.js';
import { answerFromSheets, SHEET_INTENTS } from '../lib/answers.js';
import { buildSystemPrompt } from '../lib/prompt.js';

loadLocalEnv();

const MODEL = 'gpt-4o-mini';
const MAX_HISTORY_MESSAGES = 6;
const MAX_CONTENT_LENGTH = 800;
const DEFAULT_ALLOWED_ORIGINS = [
  'https://pains1905.github.io',
  'http://localhost:3000',
  'http://localhost:3001',
  'http://localhost:5173',
];
const SUPPORTED_INTENTS = new Set(Object.values(SHEET_INTENTS));
const AUTH_REQUIRED_INTENTS = new Set([
  SHEET_INTENTS.ATTENDANCE_RATE,
  SHEET_INTENTS.ABSENCE_USAGE,
  SHEET_INTENTS.MEMBER_SUMMARY,
  SHEET_INTENTS.ATTENDANCE_PLAN,
]);
const SCHEDULE_INTENTS = new Set([
  SHEET_INTENTS.UPCOMING_SCHEDULE,
]);
const STATIC_INTENTS = new Set([SHEET_INTENTS.SOURCE_INFO]);

let openaiClient;

function getOpenAIClient() {
  if (!process.env.OPENAI_API_KEY) {
    throw new Error('OPENAI_API_KEY 환경변수가 설정되지 않았습니다.');
  }

  if (!openaiClient) {
    openaiClient = new OpenAI({
      apiKey: process.env.OPENAI_API_KEY,
    });
  }

  return openaiClient;
}

function getAllowedOrigins() {
  const configured = process.env.ALLOWED_ORIGINS;

  if (!configured) {
    return DEFAULT_ALLOWED_ORIGINS;
  }

  return configured
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
}

function setCorsHeaders(req, res) {
  const origin = req.headers.origin;
  const allowedOrigins = getAllowedOrigins();
  const allowAnyOrigin = allowedOrigins.includes('*');

  if (allowAnyOrigin) {
    res.setHeader('Access-Control-Allow-Origin', '*');
  } else if (origin && allowedOrigins.includes(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
  }

  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
}

async function readRequestBody(req) {
  if (req.body && typeof req.body === 'object') {
    return req.body;
  }

  if (typeof req.body === 'string') {
    return JSON.parse(req.body);
  }

  let rawBody = '';

  for await (const chunk of req) {
    rawBody += chunk;
  }

  if (!rawBody) {
    return {};
  }

  return JSON.parse(rawBody);
}

function sanitizeContent(content) {
  return String(content || '').trim().slice(0, MAX_CONTENT_LENGTH);
}

function sanitizeIntent(intent) {
  const normalizedIntent = String(intent || '').trim();

  return SUPPORTED_INTENTS.has(normalizedIntent) ? normalizedIntent : '';
}

function sanitizeHistory(history) {
  if (!Array.isArray(history)) {
    return [];
  }

  return history
    .filter((message) => ['user', 'assistant'].includes(message?.role))
    .map((message) => ({
      role: message.role,
      content: sanitizeContent(message.content),
    }))
    .filter((message) => message.content)
    .slice(-MAX_HISTORY_MESSAGES);
}

function hasCredentials(studentId, name) {
  return Boolean(sanitizeContent(studentId) && sanitizeContent(name));
}

async function authenticateMember(studentId, name) {
  if (!hasCredentials(studentId, name)) {
    return { member: null, authState: 'missing' };
  }

  const member = await findMemberByCredentials(studentId, name);

  return {
    member,
    authState: member ? 'authenticated' : 'failed',
  };
}

async function getMemberForIntent(intent, studentId, name) {
  if (!AUTH_REQUIRED_INTENTS.has(intent)) {
    return { member: null, authState: 'missing' };
  }

  return await authenticateMember(studentId, name);
}

export default async function handler(req, res) {
  setCorsHeaders(req, res);

  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'POST /api/chat만 지원합니다.' });
  }

  try {
    const body = await readRequestBody(req);
    const message = sanitizeContent(body.message);
    const hasIntent = Boolean(String(body.intent || '').trim());
    const intent = sanitizeIntent(body.intent);
    const studentId = sanitizeContent(body.studentId);
    const name = sanitizeContent(body.name);
    const history = sanitizeHistory(body.history);

    if (hasIntent && !intent) {
      return res.status(400).json({ error: '지원하지 않는 intent입니다.' });
    }

    if (!message && !intent) {
      return res.status(400).json({ error: 'message 또는 intent가 필요합니다.' });
    }

    if (STATIC_INTENTS.has(intent)) {
      const staticAnswer = await answerFromSheets({
        intent,
        member: null,
        authState: 'missing',
        getRequests,
        getSchedule,
      });

      return res.status(200).json({
        reply: staticAnswer.reply,
        data: staticAnswer.data || null,
        authenticated: null,
        source: 'static',
      });
    }

    if (SCHEDULE_INTENTS.has(intent)) {
      const scheduleAnswer = await answerFromSheets({
        intent,
        member: null,
        authState: 'missing',
        getRequests,
        getSchedule,
      });

      return res.status(200).json({
        reply: scheduleAnswer.reply,
        data: scheduleAnswer.data || null,
        authenticated: null,
        source: 'google-sheets',
      });
    }

    const { member, authState } = await getMemberForIntent(intent, studentId, name);
    const sheetAnswer = await answerFromSheets({
      intent,
      member,
      authState,
      getRequests,
      getSchedule,
    });

    if (sheetAnswer.handled) {
      return res.status(200).json({
        reply: sheetAnswer.reply,
        data: sheetAnswer.data || null,
        authenticated: Boolean(member),
        source: 'google-sheets',
      });
    }

    const systemPrompt = buildSystemPrompt();
    const client = getOpenAIClient();
    const completion = await client.chat.completions.create({
      model: MODEL,
      temperature: 0.2,
      messages: [
        { role: 'system', content: systemPrompt },
        ...history,
        { role: 'user', content: message },
      ],
    });
    const reply =
      completion.choices?.[0]?.message?.content?.trim() ||
      '답변을 생성하지 못했습니다. 잠시 후 다시 시도해주세요.';

    return res.status(200).json({
      reply,
      authenticated: Boolean(member),
    });
  } catch (error) {
    console.error(error);

    return res.status(500).json({
      error: error.message || '서버 오류가 발생했습니다.',
    });
  }
}
