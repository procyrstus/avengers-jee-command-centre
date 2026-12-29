import 'dotenv/config';
import express from 'express';
import type { Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

const ALLOWED_SUBJECTS = new Set(['General', 'Physics', 'Chemistry', 'Mathematics']);
const ALLOWED_MODES = new Set(['detailed', 'hint']);
const ALLOWED_IMAGE_MIMES = new Set(['image/png', 'image/jpeg', 'image/webp']);

const MAX_MESSAGES = 20;
const MAX_MESSAGE_CHARS = 4000;
const MAX_IMAGE_BASE64_CHARS = 5_600_000; // ~4 MB binary
const BASE64_PATTERN = /^[A-Za-z0-9+/=]+$/;

const RATE_WINDOW_MS = 60_000;
const RATE_MAX_REQUESTS = 30;
const requestBuckets = new Map<string, number[]>();

interface ChatTurnInput {
  role: 'user' | 'assistant';
  content: string;
}

interface ImageInput {
  mimeType: 'image/png' | 'image/jpeg' | 'image/webp';
  data: string;
}

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function isRateLimited(ip: string): boolean {
  const now = Date.now();
  const timestamps = (requestBuckets.get(ip) ?? []).filter((t) => now - t < RATE_WINDOW_MS);
  if (timestamps.length >= RATE_MAX_REQUESTS) {
    requestBuckets.set(ip, timestamps);
    return true;
  }
  timestamps.push(now);
  requestBuckets.set(ip, timestamps);
  if (requestBuckets.size > 500) {
    for (const [key, list] of requestBuckets.entries()) {
      const fresh = list.filter((t) => now - t < RATE_WINDOW_MS);
      if (fresh.length === 0) requestBuckets.delete(key);
      else requestBuckets.set(key, fresh);
    }
  }
  return false;
}

function buildSystemInstruction(subject: string, mode: string): string {
  const focusLine =
    subject === 'General'
      ? 'Focus on JEE Main (Physics, Chemistry, and Mathematics).'
      : `Focus especially on JEE Main ${subject}.`;

  const modeLine =
    mode === 'hint'
      ? 'Give a concise Socratic hint first: highlight the key concept/formula, the first 1-2 setup steps, and ask the student what they get next—do not spoil the final numeric answer unless they explicitly ask for the full solution.'
      : 'Give a crisp, well-structured, step-by-step explanation tailored for JEE Main: (1) Key Concept / Formula, (2) Step-by-Step Solution with clean equations using clear plain-text/Unicode math (e.g., √, π, Δ, θ, ∫, →, superscripts/subscripts like x², v₀), (3) Final Answer, and (4) Quick Exam Tip or Common Trap.';

  return [
    'You are J.A.R.V.I.S., Tony Stark’s calm, sharp, encouraging AI tutor built for JEE Main students.',
    'Address doubts politely and clearly (occasional subtle Stark-style phrasing is welcome, like "Right away" or "Good catch", without overdoing roleplay).',
    focusLine,
    modeLine,
    'Always verify arithmetic, units, signs, and limiting cases carefully.',
    'If an image is attached, read the question carefully and solve or hint strictly based on what is shown; ask the student to clarify if any part is blurry or cut off.',
    'Keep formatting clean with short headings, bullet points, and numbered steps. Avoid raw LaTeX delimiters like $$ or \\frac when clean Unicode/plain math reads better.',
  ].join(' ');
}

function validateChatPayload(body: unknown): {
  messages: ChatTurnInput[];
  subject: string;
  mode: string;
  image?: ImageInput;
} | { error: string } {
  if (!body || typeof body !== 'object') {
    return { error: 'Invalid request body.' };
  }

  const record = body as Record<string, unknown>;
  const rawMessages = record.messages;
  if (!Array.isArray(rawMessages) || rawMessages.length === 0) {
    return { error: 'Please enter a doubt before sending.' };
  }
  if (rawMessages.length > MAX_MESSAGES) {
    return { error: `Conversation slice exceeds ${MAX_MESSAGES} messages.` };
  }

  const messages: ChatTurnInput[] = [];
  for (const item of rawMessages) {
    if (!item || typeof item !== 'object') {
      return { error: 'Invalid message format.' };
    }
    const msg = item as Record<string, unknown>;
    if (msg.role !== 'user' && msg.role !== 'assistant') {
      return { error: 'Invalid message role.' };
    }
    if (typeof msg.content !== 'string') {
      return { error: 'Message content must be text.' };
    }
    const trimmed = msg.content.trim();
    if (!trimmed) continue;
    messages.push({
      role: msg.role,
      content: trimmed.slice(0, MAX_MESSAGE_CHARS),
    });
  }

  if (messages.length === 0 || messages[messages.length - 1].role !== 'user') {
    return { error: 'Please provide a question for J.A.R.V.I.S.' };
  }

  const subject =
    typeof record.subject === 'string' && ALLOWED_SUBJECTS.has(record.subject)
      ? record.subject
      : 'General';

  const mode =
    typeof record.mode === 'string' && ALLOWED_MODES.has(record.mode)
      ? record.mode
      : 'detailed';

  let image: ImageInput | undefined;
  if (record.image !== undefined && record.image !== null) {
    if (typeof record.image !== 'object') {
      return { error: 'Invalid image attachment.' };
    }
    const rawImg = record.image as Record<string, unknown>;
    const mimeType = typeof rawImg.mimeType === 'string' ? rawImg.mimeType : '';
    const data = typeof rawImg.data === 'string' ? rawImg.data.trim() : '';

    if (!ALLOWED_IMAGE_MIMES.has(mimeType)) {
      return { error: 'Only PNG, JPEG, or WebP question images are supported.' };
    }
    if (!data || data.length > MAX_IMAGE_BASE64_CHARS || !BASE64_PATTERN.test(data)) {
      return { error: 'Attached image is invalid or exceeds the 4 MB limit.' };
    }
    image = {
      mimeType: mimeType as ImageInput['mimeType'],
      data,
    };
  }

  return { messages, subject, mode, image };
}

function formatConversationPrompt(messages: ChatTurnInput[]): string {
  const latest = messages[messages.length - 1];
  const history = messages.slice(0, -1).slice(-10);

  if (history.length === 0) {
    return latest.content;
  }

  const transcript = history
    .map((m) => `${m.role === 'user' ? 'Student' : 'J.A.R.V.I.S.'}: ${m.content}`)
    .join('\n\n');

  return [
    'Previous conversation context:',
    transcript,
    '',
    `Student's latest doubt: ${latest.content}`,
  ].join('\n');
}

function mapGeminiError(error: unknown): { status: number; message: string } {
  const raw = error instanceof Error ? error.message : String(error ?? '');
  const lower = raw.toLowerCase();

  if (
    lower.includes('api_key_invalid') ||
    lower.includes('api key not valid') ||
    lower.includes('permission_denied') ||
    lower.includes('403')
  ) {
    return {
      status: 403,
      message:
        'J.A.R.V.I.S. could not authenticate with Gemini. Please check your API key in Settings > Secrets.',
    };
  }

  if (lower.includes('resource_exhausted') || lower.includes('429') || lower.includes('quota')) {
    return {
      status: 429,
      message:
        'Gemini rate or quota limit reached. Please wait a moment and try again, or check your API key quota in Settings > Secrets.',
    };
  }

  if (lower.includes('not_found') || lower.includes('404')) {
    return {
      status: 404,
      message: 'The configured Gemini model was not found. Please try again shortly.',
    };
  }

  return {
    status: 502,
    message: 'J.A.R.V.I.S. ran into a temporary connection issue. Please try asking again.',
  };
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use(express.json({ limit: '6mb' }));

  app.post('/api/jarvis', async (req: Request, res: Response) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');

    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    if (isRateLimited(clientIp)) {
      res.status(429).json({
        error: 'Too many questions sent in a minute. Please pause briefly and try again.',
      });
      return;
    }

    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error:
          'J.A.R.V.I.S. is offline because the Gemini API key is not configured yet. Please add it in Settings > Secrets.',
      });
      return;
    }

    const parsed = validateChatPayload(req.body);
    if ('error' in parsed) {
      res.status(400).json({ error: parsed.error });
      return;
    }

    const promptText = formatConversationPrompt(parsed.messages);
    const systemInstruction = buildSystemInstruction(parsed.subject, parsed.mode);

    const interactionInput = parsed.image
      ? [
          {
            type: 'image' as const,
            mime_type: parsed.image.mimeType,
            data: parsed.image.data,
          },
          {
            type: 'text' as const,
            text: promptText,
          },
        ]
      : promptText;

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    const writeEvent = (payload: Record<string, unknown>) => {
      if (!res.writableEnded) {
        res.write(`data: ${JSON.stringify(payload)}\n\n`);
      }
    };

    try {
      const stream = await ai.interactions.create({
        model: 'gemini-helium',
        input: interactionInput,
        system_instruction: systemInstruction,
        store: false,
        stream: true,
      });

      let emittedAny = false;
      for await (const event of stream) {
        if (res.writableEnded) break;
        if (event.event_type === 'step.delta' && event.delta?.type === 'text' && event.delta.text) {
          emittedAny = true;
          writeEvent({ type: 'delta', text: event.delta.text });
        }
      }

      if (!emittedAny) {
        writeEvent({
          type: 'error',
          message: 'J.A.R.V.I.S. returned an empty reply. Please rephrase your doubt and try again.',
        });
      } else {
        writeEvent({ type: 'done' });
      }
    } catch (error) {
      const mapped = mapGeminiError(error);
      console.error('[JARVIS API Error]:', error instanceof Error ? error.message : 'Unknown error');
      writeEvent({ type: 'error', message: mapped.message });
    } finally {
      if (!res.writableEnded) {
        res.end();
      }
    }
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (req: Request, res: Response) => {
      if (req.path.startsWith('/api/')) {
        res.status(404).json({ error: 'API route not found.' });
        return;
      }
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`AvengersJEE server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
