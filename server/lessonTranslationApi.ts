import crypto from 'node:crypto';
import process from 'node:process';
import express from 'express';
import type { Express, Request, Response } from 'express';
import { GoogleGenAI } from '@google/genai';

export type SupportedLessonLanguage = 'en' | 'rw' | 'fr' | 'sw';

export interface TranslationSegmentInput {
  key: string;
  text: string;
}

export interface TranslateLessonRequestBody {
  targetLanguage: SupportedLessonLanguage;
  sourceLanguage?: SupportedLessonLanguage | 'auto';
  segments: TranslationSegmentInput[];
}

export interface LessonTranslationApiOptions {
  /** Optional override used only in automated tests to avoid live network calls. */
  translateBatchFn?: (
    segments: TranslationSegmentInput[],
    targetLanguage: SupportedLessonLanguage,
    sourceLanguage: SupportedLessonLanguage | 'auto'
  ) => Promise<Record<string, string>>;
  apiKey?: string;
}

const LANGUAGE_NAMES: Record<SupportedLessonLanguage, string> = {
  en: 'English',
  rw: 'Kinyarwanda (Ikinyarwanda)',
  fr: 'French (Français)',
  sw: 'Kiswahili (Swahili)'
};

const VALID_LANGS = new Set<string>(['en', 'rw', 'fr', 'sw']);
const MAX_SEGMENTS = 160;
const MAX_KEY_LENGTH = 120;
const MAX_SEGMENT_CHARS = 10_000;
const MAX_TOTAL_CHARS = 60_000;
const BATCH_MAX_ITEMS = 30;
const BATCH_MAX_CHARS = 10_000;
const CACHE_MAX_ENTRIES = 3_000;
const CACHE_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours
const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX_REQUESTS = 120;
const UPSTREAM_BATCH_TIMEOUT_MS = 45_000;
const TRANSLATION_MODEL = 'gemini-3.5-flash-lite';
const FALLBACK_TRANSLATION_MODEL = 'gemini-helium';

interface CacheEntry {
  value: string;
  expiresAt: number;
}

const translationCache = new Map<string, CacheEntry>();
const ipRateBuckets = new Map<string, { count: number; resetAt: number }>();

function getCacheKey(targetLang: SupportedLessonLanguage, text: string): string {
  const hash = crypto.createHash('sha256').update(`${targetLang}\0${text}`).digest('hex');
  return `${targetLang}:${hash}`;
}

function getCachedTranslation(targetLang: SupportedLessonLanguage, text: string): string | null {
  const key = getCacheKey(targetLang, text);
  const entry = translationCache.get(key);
  if (!entry) return null;
  if (entry.expiresAt < Date.now()) {
    translationCache.delete(key);
    return null;
  }
  // Refresh insertion order for simple LRU eviction
  translationCache.delete(key);
  translationCache.set(key, entry);
  return entry.value;
}

function setCachedTranslation(targetLang: SupportedLessonLanguage, text: string, value: string): void {
  const key = getCacheKey(targetLang, text);
  if (translationCache.size >= CACHE_MAX_ENTRIES) {
    const oldestKey = translationCache.keys().next().value;
    if (oldestKey) translationCache.delete(oldestKey);
  }
  translationCache.set(key, {
    value,
    expiresAt: Date.now() + CACHE_TTL_MS
  });
}

function checkRateLimit(ip: string): { allowed: boolean; retryAfterSec?: number } {
  const now = Date.now();
  if (ipRateBuckets.size > 5_000) {
    for (const [k, v] of ipRateBuckets.entries()) {
      if (v.resetAt <= now) ipRateBuckets.delete(k);
    }
  }
  const bucket = ipRateBuckets.get(ip);
  if (!bucket || bucket.resetAt <= now) {
    ipRateBuckets.set(ip, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
    return { allowed: true };
  }
  if (bucket.count >= RATE_LIMIT_MAX_REQUESTS) {
    return { allowed: false, retryAfterSec: Math.max(1, Math.ceil((bucket.resetAt - now) / 1000)) };
  }
  bucket.count += 1;
  return { allowed: true };
}

/**
 * Returns true if the string contains zero translatable letters (empty, pure numbers, dates, URLs, symbols).
 */
function shouldSkipTranslation(text: string): boolean {
  const trimmed = text.trim();
  if (!trimmed) return true;
  if (/^https?:\/\/\S+$/i.test(trimmed)) return true;
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return true;
  // Pure digits, punctuation, whitespace, or symbols
  if (!/\p{L}/u.test(trimmed)) return true;
  return false;
}

function getClientIp(req: Request): string {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.trim()) {
    return forwarded.split(',')[0].trim();
  }
  return req.socket?.remoteAddress || 'unknown';
}

function buildSystemInstruction(
  targetLanguage: SupportedLessonLanguage,
  sourceLanguage: SupportedLessonLanguage | 'auto'
): string {
  const targetName = LANGUAGE_NAMES[targetLanguage];
  const sourceClause =
    sourceLanguage === 'auto'
      ? 'Automatically detect the source language of each segment (commonly English, Kinyarwanda, French, or Kiswahili).'
      : `The source content is primarily in ${LANGUAGE_NAMES[sourceLanguage]}, though individual terms may be in English, Kinyarwanda, French, or Kiswahili.`;

  const extraGlossary =
    targetLanguage === 'rw'
      ? 'Use natural, accurate Rwandan educational Kinyarwanda consistent with REB/MINEDUC Competence-Based Curriculum (CBC) terminology (e.g., Unit competence -> "Ubushobozi bw\'ingenzi bugamijwe ku mutwe", Instructional Objectives -> "Intego z\'isomo", Teacher\'s activities -> "Ibikorwa by\'umwarimu", Learner\'s activities -> "Ibikorwa by\'umunyeshuri", Generic competences -> "Ubushobozi rusange", Cross-cutting issues -> "Insanganyamatsiko zambukiranya amasomo", Self-evaluation -> "Isuzuma mwarimu yikora", End of unit assessment -> "Isuzuma ry\'umusozo w\'umutwe", Introduction -> "Intangiriro", Lesson Development -> "Isomo nyirizina", Conclusion -> "Umusuzo").'
      : targetLanguage === 'fr'
        ? 'Use accurate, natural academic French consistent with Rwanda REB/MINEDUC Competence-Based Curriculum (CBC) terminology (e.g., Key Unit Competence -> "Compétence clé de l\'unité", Instructional Objectives -> "Objectifs pédagogiques", Teacher\'s activities -> "Activités de l\'enseignant", Learner\'s activities -> "Activités de l\'apprenant", Generic competences -> "Compétences génériques", Cross-cutting issues -> "Thèmes transversaux", Self-evaluation -> "Auto-évaluation de l\'enseignant", End of unit assessment -> "Évaluation de fin d\'unité").'
        : targetLanguage === 'sw'
          ? 'Use natural, accurate educational Kiswahili consistent with Rwanda REB/MINEDUC Competence-Based Curriculum (CBC) terminology (e.g., Key Unit Competence -> "Umahiri Mkuu wa Mada", Instructional Objectives -> "Malengo ya Somo", Teacher\'s activities -> "Shughuli za Mwalimu", Learner\'s activities -> "Shughuli za Wanafunzi", Generic competences -> "Umahiri wa Jumla", Cross-Cutting Issues -> "Masuala Mtambuka", Self-evaluation -> "Tathmini ya Mwalimu", End of unit assessment -> "Tathmini ya mwisho wa mada", Introduction -> "Utangulizi", Development -> "Uendelezaji", Conclusion -> "Hitimisho").'
          : 'Use clear, natural, accurate educational English consistent with Rwanda REB/MINEDUC Competence-Based Curriculum (CBC) terminology.';

  return [
    `You are an expert educational translator specializing in Rwanda's Competence-Based Curriculum (CBC).`,
    sourceClause,
    `Translate every segment's text faithfully and completely into ${targetName}.`,
    extraGlossary,
    `Strict rules:`,
    `1. Preserve the exact meaning, educational intent, learning objectives, teaching steps, and assessment questions.`,
    `2. Do NOT omit, summarize, shorten, paraphrase away details, or invent new content.`,
    `3. Preserve line breaks (\\n), bullet points (•, -, *), numbering (1., 2., 1.1, a), b)), and parenthetical structure.`,
    `4. Keep proper nouns, school names, person names, acronyms (REB, MINEDUC, CBC, SET, ICT), class codes (P1–P6, S1–S6), and numeric values intact.`,
    `5. If a segment is already fully written in ${targetName}, return it unchanged in clean ${targetName}.`,
    `6. Return a JSON object containing a "translations" array where EVERY input item's exact "key" is preserved one-for-one with its translated "text".`
  ].join('\n');
}

function chunkSegments(segments: TranslationSegmentInput[]): TranslationSegmentInput[][] {
  const batches: TranslationSegmentInput[][] = [];
  let current: TranslationSegmentInput[] = [];
  let currentChars = 0;

  for (const seg of segments) {
    if (
      current.length > 0 &&
      (current.length >= BATCH_MAX_ITEMS || currentChars + seg.text.length > BATCH_MAX_CHARS)
    ) {
      batches.push(current);
      current = [];
      currentChars = 0;
    }
    current.push(seg);
    currentChars += seg.text.length;
  }
  if (current.length > 0) {
    batches.push(current);
  }
  return batches;
}

function extractStatusCode(err: unknown): number {
  if (!err || typeof err !== 'object') return 0;
  const anyErr = err as { status?: number; statusCode?: number; code?: number };
  if (typeof anyErr.status === 'number') return anyErr.status;
  if (typeof anyErr.statusCode === 'number') return anyErr.statusCode;
  if (typeof anyErr.code === 'number') return anyErr.code;
  return 0;
}

function formatTranslationError(err: unknown): { status: number; message: string } {
  const rawMessage = err instanceof Error ? err.message : String(err || 'Translation failed');
  const code = extractStatusCode(err);

  if (code === 401 || code === 403 || /API_KEY_INVALID|PERMISSION_DENIED/i.test(rawMessage)) {
    return {
      status: 503,
      message: 'Translation service credentials are unavailable or invalid. Please check GEMINI_API_KEY in Settings > Secrets.'
    };
  }
  if (code === 429 || /RESOURCE_EXHAUSTED|quota|rate limit/i.test(rawMessage)) {
    return {
      status: 429,
      message: 'Translation service is temporarily busy (quota reached). Your original lesson content has been preserved — please try again shortly.'
    };
  }
  if (code === 404 || /NOT_FOUND/i.test(rawMessage)) {
    return {
      status: 502,
      message: 'The configured translation model could not be reached. Your original lesson content has been preserved.'
    };
  }
  if (/AbortError|timeout|timed out/i.test(rawMessage)) {
    return {
      status: 504,
      message: 'Translation took too long and timed out. Your original lesson content has been preserved — please try again.'
    };
  }
  return {
    status: 502,
    message: 'Unable to translate lesson content right now. Your original lesson content has been preserved — please retry.'
  };
}

function isDailyQuotaError(err: unknown): boolean {
  const msg = String(err || '');
  return /per day|daily|requests per day|retry in \d+h/i.test(msg);
}

async function translateBatchWithGemini(
  ai: GoogleGenAI,
  segments: TranslationSegmentInput[],
  targetLanguage: SupportedLessonLanguage,
  sourceLanguage: SupportedLessonLanguage | 'auto'
): Promise<{ result: Record<string, string>; model: string }> {
  const payload = JSON.stringify({
    targetLanguage: LANGUAGE_NAMES[targetLanguage],
    items: segments.map((s) => ({ key: s.key, text: s.text }))
  });

  const systemInstruction = buildSystemInstruction(targetLanguage, sourceLanguage);

  const modelsToTry = [TRANSLATION_MODEL, FALLBACK_TRANSLATION_MODEL];
  let lastError: unknown = null;

  for (const model of modelsToTry) {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        let timeoutId: ReturnType<typeof setTimeout> | undefined;
        const interaction = await Promise.race([
          ai.interactions.create({
            model,
            input: payload,
            system_instruction: systemInstruction,
            generation_config: {
              thinking_level: 'minimal'
            },
            response_format: {
              type: 'text',
              mime_type: 'application/json',
              schema: {
                type: 'object',
                properties: {
                  translations: {
                    type: 'array',
                    items: {
                      type: 'object',
                      properties: {
                        key: { type: 'string', description: 'Exact key copied from input item.' },
                        text: { type: 'string', description: 'Complete translated text preserving formatting.' }
                      },
                      required: ['key', 'text']
                    }
                  }
                },
                required: ['translations']
              }
            },
            store: false
          }),
          new Promise<never>((_, reject) => {
            timeoutId = setTimeout(
              () => reject(new Error(`Translation request timed out after ${Math.round(UPSTREAM_BATCH_TIMEOUT_MS / 1000)} seconds.`)),
              UPSTREAM_BATCH_TIMEOUT_MS
            );
          })
        ]).finally(() => {
          if (timeoutId) clearTimeout(timeoutId);
        });

        const rawJson = interaction.output_text?.trim();
        if (!rawJson) {
          throw new Error('Translation model returned an empty response.');
        }

        let parsed: { translations?: Array<{ key?: unknown; text?: unknown }> };
        try {
          parsed = JSON.parse(rawJson);
        } catch {
          throw new Error('Translation model returned malformed JSON.');
        }

        if (!parsed || !Array.isArray(parsed.translations)) {
          throw new Error('Translation response missing translations array.');
        }

        const result: Record<string, string> = {};
        for (const entry of parsed.translations) {
          if (entry && typeof entry.key === 'string' && typeof entry.text === 'string') {
            result[entry.key] = entry.text;
          }
        }

        const missingKeys = segments.filter((s) => typeof result[s.key] !== 'string');
        if (missingKeys.length > 0) {
          throw new Error(`Translation response missing ${missingKeys.length} segment(s).`);
        }

        return { result, model };
      } catch (err) {
        lastError = err;
        const status = extractStatusCode(err);
        const dailyQuota = isDailyQuotaError(err);
        const isAuthError = status === 401 || status === 403 || /API_KEY_INVALID|PERMISSION_DENIED/i.test(String(err));
        if (isAuthError) {
          throw err;
        }
        const canRetrySameModel =
          attempt === 0 &&
          !dailyQuota &&
          (status === 429 || status >= 500 || /timeout|empty response|malformed JSON|missing/i.test(String(err)));
        if (canRetrySameModel) {
          await new Promise((resolve) => setTimeout(resolve, 600));
          continue;
        }
        // Only fall back to secondary model if primary hit quota/404/5xx/timeout
        const canFallbackModel =
          model === TRANSLATION_MODEL &&
          (status === 429 || status === 404 || status >= 500 || /RESOURCE_EXHAUSTED|NOT_FOUND|timeout|empty response|malformed JSON|missing/i.test(String(err)));
        if (canFallbackModel) {
          break;
        }
        throw err;
      }
    }
  }

  throw lastError || new Error('Translation failed after retry.');
}

function validateAndNormalizeBody(body: unknown): {
  ok: true;
  targetLanguage: SupportedLessonLanguage;
  sourceLanguage: SupportedLessonLanguage | 'auto';
  segments: TranslationSegmentInput[];
} | { ok: false; status: number; error: string } {
  if (!body || typeof body !== 'object') {
    return { ok: false, status: 400, error: 'Invalid JSON request body.' };
  }

  const record = body as Record<string, unknown>;
  const targetLanguage = record.targetLanguage;
  if (typeof targetLanguage !== 'string' || !VALID_LANGS.has(targetLanguage)) {
    return {
      ok: false,
      status: 400,
      error: 'targetLanguage must be one of "en", "rw", "fr", or "sw".'
    };
  }

  let sourceLanguage: SupportedLessonLanguage | 'auto' = 'auto';
  if (record.sourceLanguage !== undefined && record.sourceLanguage !== null && record.sourceLanguage !== '') {
    if (
      typeof record.sourceLanguage !== 'string' ||
      (record.sourceLanguage !== 'auto' && !VALID_LANGS.has(record.sourceLanguage))
    ) {
      return {
        ok: false,
        status: 400,
        error: 'sourceLanguage must be "auto", "en", "rw", "fr", or "sw".'
      };
    }
    sourceLanguage = record.sourceLanguage as SupportedLessonLanguage | 'auto';
  }

  if (!Array.isArray(record.segments)) {
    return { ok: false, status: 400, error: 'segments must be an array.' };
  }
  if (record.segments.length === 0) {
    return {
      ok: true,
      targetLanguage: targetLanguage as SupportedLessonLanguage,
      sourceLanguage,
      segments: []
    };
  }
  if (record.segments.length > MAX_SEGMENTS) {
    return {
      ok: false,
      status: 413,
      error: `Too many segments (maximum ${MAX_SEGMENTS} per request).`
    };
  }

  const normalized: TranslationSegmentInput[] = [];
  const seenKeys = new Set<string>();
  let totalChars = 0;

  for (const item of record.segments) {
    if (!item || typeof item !== 'object') {
      return { ok: false, status: 400, error: 'Each segment must be an object with key and text.' };
    }
    const { key, text } = item as { key?: unknown; text?: unknown };
    if (typeof key !== 'string' || !key.trim() || key.length > MAX_KEY_LENGTH) {
      return { ok: false, status: 400, error: 'Each segment must have a valid string key.' };
    }
    if (typeof text !== 'string') {
      return { ok: false, status: 400, error: `Segment "${key}" must have a string text value.` };
    }
    if (text.length > MAX_SEGMENT_CHARS) {
      return {
        ok: false,
        status: 413,
        error: `Segment "${key}" exceeds the maximum length of ${MAX_SEGMENT_CHARS} characters.`
      };
    }
    const cleanKey = key.trim();
    if (seenKeys.has(cleanKey)) {
      continue;
    }
    seenKeys.add(cleanKey);
    totalChars += text.length;
    if (totalChars > MAX_TOTAL_CHARS) {
      return {
        ok: false,
        status: 413,
        error: `Total translation request exceeds ${MAX_TOTAL_CHARS} characters.`
      };
    }
    normalized.push({ key: cleanKey, text });
  }

  return {
    ok: true,
    targetLanguage: targetLanguage as SupportedLessonLanguage,
    sourceLanguage,
    segments: normalized
  };
}

export function mountLessonTranslationApi(
  app: Express,
  options: LessonTranslationApiOptions = {}
): void {
  const jsonParser = express.json({ limit: '256kb' });

  app.post('/api/lesson-plan/translate', jsonParser, async (req: Request, res: Response) => {
    const rateCheck = checkRateLimit(getClientIp(req));
    if (!rateCheck.allowed) {
      res.setHeader('Retry-After', String(rateCheck.retryAfterSec || 60));
      res.status(429).json({
        success: false,
        error: 'Too many translation requests. Please wait a moment and try again.'
      });
      return;
    }

    const validation = validateAndNormalizeBody(req.body);
    if (!validation.ok) {
      res.status(validation.status).json({ success: false, error: validation.error });
      return;
    }

    const { targetLanguage, sourceLanguage, segments } = validation;
    if (segments.length === 0) {
      res.status(200).json({
        success: true,
        targetLanguage,
        translations: {},
        cachedCount: 0,
        translatedCount: 0
      });
      return;
    }

    const translations: Record<string, string> = {};
    const pending: TranslationSegmentInput[] = [];
    let cachedCount = 0;

    for (const seg of segments) {
      if (shouldSkipTranslation(seg.text)) {
        translations[seg.key] = seg.text;
        continue;
      }
      const cached = getCachedTranslation(targetLanguage, seg.text);
      if (cached !== null) {
        translations[seg.key] = cached;
        cachedCount += 1;
      } else {
        pending.push(seg);
      }
    }

    if (pending.length === 0) {
      res.status(200).json({
        success: true,
        targetLanguage,
        translations,
        cachedCount,
        translatedCount: 0
      });
      return;
    }

    const apiKey = (options.apiKey ?? process.env.GEMINI_API_KEY ?? '').trim();
    if (!options.translateBatchFn && !apiKey) {
      res.status(503).json({
        success: false,
        error: 'Translation service is not configured yet (missing GEMINI_API_KEY in Settings > Secrets). Your original lesson content has been preserved.'
      });
      return;
    }

    const ai = options.translateBatchFn
      ? null
      : new GoogleGenAI({
          apiKey,
          httpOptions: {
            retryOptions: { attempts: 1 },
            headers: { 'User-Agent': 'aistudio-build' }
          }
        });

    try {
      const batches = chunkSegments(pending);
      let translatedCount = 0;
      let usedModel = options.translateBatchFn ? 'custom' : TRANSLATION_MODEL;

      for (const batch of batches) {
        let batchResult: Record<string, string>;
        if (options.translateBatchFn) {
          batchResult = await options.translateBatchFn(batch, targetLanguage, sourceLanguage);
        } else {
          const batchRes = await translateBatchWithGemini(ai!, batch, targetLanguage, sourceLanguage);
          batchResult = batchRes.result;
          usedModel = batchRes.model;
        }

        for (const seg of batch) {
          const translatedText = batchResult[seg.key];
          if (typeof translatedText !== 'string') {
            throw new Error(`Missing translated output for segment "${seg.key}".`);
          }
          translations[seg.key] = translatedText;
          setCachedTranslation(targetLanguage, seg.text, translatedText);
          translatedCount += 1;
        }
      }

      res.status(200).json({
        success: true,
        targetLanguage,
        translations,
        cachedCount,
        translatedCount,
        model: usedModel
      });
    } catch (err) {
      const formatted = formatTranslationError(err);
      res.status(formatted.status).json({
        success: false,
        error: formatted.message
      });
    }
  });
}

export function clearServerTranslationCacheForTests(): void {
  translationCache.clear();
  ipRateBuckets.clear();
}
