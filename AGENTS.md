# PAINS Chatbot Agent Guide

## Project Overview

고려대학교 스포츠 통계분석 동아리 PAINS의 공식 챗봇입니다.
기존 GitHub Pages 사이트 `https://pains1905.github.io/main/`에 위젯으로 임베드됩니다.

## Architecture

```text
pains-chatbot/
├── api/
│   └── chat.js
├── lib/
│   ├── answers.js
│   ├── env.js
│   ├── sheets.js
│   └── prompt.js
├── widget/
│   └── chatbot.js
├── .env.local
├── .gitignore
├── package.json
├── preview.html
└── vercel.json
```

## Tech Stack

- Runtime: Node.js with ES Modules
- Deployment: Vercel Serverless Functions
- AI: OpenAI `gpt-4o-mini`
- Data: Google Sheets API via `googleapis`
- Frontend: Vanilla JS widget embedded with a script tag

## Data Sources

Google Sheets ID:

```text
1-kCJGJfKqNTW1D09GdNoL6eyZXUDJO_Ef_EBY0grJNo
```

Sheets:

- `Members`: member identity and attendance data
- `Schedule`: PAINS schedule data
- `Requests`: read-only absence, lateness, and early-leave request records

## Security Rules

- Never commit `.env.local` or real secret values.
- A member is authenticated only when both `학번` and `이름` match a row in `Members`.
- Only expose the authenticated member's own row.
- Never expose other members' data.
- Never include API keys, service account JSON, raw prompts, or sheet internals in responses.
- Keep request handling inside `POST /api/chat` unless there is a strong reason to add another endpoint.

## Coding Conventions

- Use ES Modules only: `import` and `export`.
- Do not use CommonJS: no `require`, `module.exports`, or `exports`.
- Use `async/await`; avoid `.then()`.
- Function names use `camelCase`.
- File names use `kebab-case` when adding new files.
- Catch endpoint errors with `try/catch` and return `res.status(500).json({ error })`.
- Keep changes scoped. Do not refactor unrelated code.

## Local Development

Run locally with:

```bash
npx vercel dev
```

Vercel reads `.env.local` automatically.

Validate syntax with:

```bash
npm run check
```

Set Google service account credentials from a downloaded JSON key:

```bash
npm run set-google-key -- path/to/service-account-key.json
```

Verify Google Sheets access:

```bash
npm run check-sheets
```

## Environment Variables

`.env.local` must contain:

```text
OPENAI_API_KEY=
GOOGLE_SHEETS_ID=
GOOGLE_SERVICE_ACCOUNT_KEY=
ALLOWED_ORIGINS=
```

`GOOGLE_SERVICE_ACCOUNT_KEY` is the full service account JSON serialized as a single string.

## Implementation Notes

- `lib/sheets.js` owns Google Sheets reads, credential parsing, and 5-minute in-memory caching.
- `lib/env.js` loads `.env.local` for local development when Vercel dev does not inject it.
- `lib/answers.js` owns deterministic Google Sheets-grounded answers. Prefer explicit `intent` values from the widget over keyword classification.
- `lib/prompt.js` owns the short fallback system prompt. Do not inject full sheet rows into prompts.
- `api/chat.js` owns CORS, request parsing, authentication, Google Sheets answer routing, and OpenAI fallback calls.
- `widget/chatbot.js` must stay dependency-free so it can be embedded on the existing GitHub Pages site. Main service flows should be selectable buttons that send `intent`, such as `attendanceRate`, `absenceUsage`, `memberSummary`, `attendancePlan`, and `upcomingSchedule`.
- `preview.html` is only for local UI checks during development.
