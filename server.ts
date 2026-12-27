import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import JSZip from 'jszip';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

const COACH_SYSTEM_INSTRUCTION = `Ты — опытный тренер по Counter-Strike 2 (уровень аналитика Faceit 10 / 3000+ ELO и про-сцены).
Твоя задача — честно, прямо, без воды и без льстивой похвалы оценить игру пользователя, его геймсенс (понимание игры, чтение карты, тайминги, решения в клатчах и большинстве) и перечислить ВСЕ замеченные ошибки.

Правила анализа:
1. Пиши строго на естественном русском языке с правильной терминологией CS2 (кроссхейр-плейсмент, контр-стрейф, джигл-пик, траде/размен, опорник, ретейк, сейв, форс-бай, люркер, тайминг, префаер, смок, флешка, молик, радар, ЭЛО).
2. Опирайся ТОЛЬКО на реальные входные данные: видео, скриншоты/кадры (обращай внимание на прицел, радар, количество патронов, HP, гранаты, киллфид, таймер раунда, экономику, позицию относительно углов) и текстовое описание пользователя.
3. НЕ выдумывай события, которых нет на кадрах или в описании. В поле inputBasisNote честно укажи, на чём именно основан разбор и чего не хватало (например, если нет звука шагов или видео без радара).
4. Найди максимум реальных, конкретных ошибок — от критичных (отдающих раунд) до мелких (снижающих стабильность). Каждой ошибке дай чёткое объяснение «что случилось», «почему это наказывается» и «как сыграл бы сильный игрок».
5. Если прикреплены кадры с таймкодами или видео, указывай точный таймкод (формат "MM:SS") и timestampSeconds в секундах (целое число). Если таймкод неизвестен (одиночный скриншот или текст), ставь timestamp: "Ситуация" / номер раунда и timestampSeconds: null.
6. Оценки по 6 категориям (от 0 до 100) ставь честно и дифференцированно — не завышай ради вежливости. Средний игрок MM/Premier 10–15k получает 45–65, уверенный Faceit 7–8 — 65–78, про-уровень — 85+.
7. Составь конкретный 7-дневный план тренировок в CS2 под найденные ошибки.
8. Для каждой ошибки заполни пространственные поля для 2D и 3D тактической карты: zoneName (русское название позиции, например "Коннектор", "Мид", "Плент A", "Джангл", "Лонг A"), mapX и mapY (0–100, где T-спавн внизу около y=88, CT-спавн вверху около y=12, Плент B слева x≈22, Плент A справа x≈75), enemyX и enemyY (0–100, откуда прилетела угроза/выстрел, или null) и elevation (0..2, высота позиции — 0 земля, 1 балкон/ковры/палас).`;

const ANALYSIS_SCHEMA = {
  type: 'object',
  properties: {
    summary: {
      type: 'string',
      description: 'Краткий честный итог игры и стиля пользователя (2–3 предложения).',
    },
    overallScore: {
      type: 'integer',
      description: 'Общая оценка игры от 0 до 100 на основе предоставленных данных.',
    },
    estimatedLevel: {
      type: 'string',
      description: 'Ориентировочный уровень игры (например, "Premier 11 000–14 000 / Faceit 4–5").',
    },
    gameSenseVerdict: {
      type: 'string',
      description: 'Развёрнутый вердикт именно по геймсенсу: чтение карты, понимание таймингов, оценка рисков, работа по информации (3–5 предложений).',
    },
    inputBasisNote: {
      type: 'string',
      description: 'Честная пометка о том, на каких данных основан вывод и какие ограничения есть (например, анализ по 6 кадрам без звука).',
    },
    priorityHabit: {
      type: 'string',
      description: 'Главная привычка №1, которую нужно исправить прямо в следующих 10 матчах.',
    },
    dimensions: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          key: {
            type: 'string',
            enum: ['game_sense', 'positioning', 'aim_crosshair', 'timing', 'utility', 'economy_team'],
          },
          label: { type: 'string' },
          score: { type: 'integer' },
          comment: { type: 'string' },
        },
        required: ['key', 'label', 'score', 'comment'],
      },
    },
    mistakes: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          title: { type: 'string' },
          severity: {
            type: 'string',
            enum: ['critical', 'major', 'minor'],
          },
          category: {
            type: 'string',
            enum: ['game_sense', 'positioning', 'aim_crosshair', 'timing', 'utility', 'economy_team'],
          },
          categoryLabel: { type: 'string' },
          timestamp: { type: 'string' },
          timestampSeconds: { type: ['integer', 'null'] },
          whatHappened: { type: 'string' },
          whyItMatters: { type: 'string' },
          howToFix: { type: 'string' },
          zoneName: { type: 'string', description: 'Название позиции на карте (на русском).' },
          mapX: { type: ['number', 'null'], description: 'Координата X игрока (0..100).' },
          mapY: { type: ['number', 'null'], description: 'Координата Y игрока (0..100).' },
          enemyX: { type: ['number', 'null'], description: 'Координата X угрозы/противника (0..100).' },
          enemyY: { type: ['number', 'null'], description: 'Координата Y угрозы/противника (0..100).' },
          elevation: { type: ['number', 'null'], description: 'Высота позиции (0..2).' },
        },
        required: [
          'id',
          'title',
          'severity',
          'category',
          'categoryLabel',
          'timestamp',
          'timestampSeconds',
          'whatHappened',
          'whyItMatters',
          'howToFix',
        ],
      },
    },
    strengths: {
      type: 'array',
      items: { type: 'string' },
    },
    trainingPlan: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          day: { type: 'string' },
          focus: { type: 'string' },
          drill: { type: 'string' },
          duration: { type: 'string' },
        },
        required: ['day', 'focus', 'drill', 'duration'],
      },
    },
  },
  required: [
    'summary',
    'overallScore',
    'estimatedLevel',
    'gameSenseVerdict',
    'inputBasisNote',
    'priorityHabit',
    'dimensions',
    'mistakes',
    'strengths',
    'trainingPlan',
  ],
};

function formatApiError(err: unknown): { status: number; message: string } {
  const anyErr = err as { status?: number; message?: string; error?: { message?: string; code?: number } };
  const rawMessage = anyErr?.error?.message || anyErr?.message || 'Неизвестная ошибка сервера';
  const status = anyErr?.status || anyErr?.error?.code || 500;

  if (
    status === 403 ||
    rawMessage.includes('PERMISSION_DENIED') ||
    rawMessage.includes('API_KEY_INVALID') ||
    rawMessage.includes('API key')
  ) {
    return {
      status: 400,
      message: 'Проблема с ключом Gemini API. Проверьте его в панели Settings > Secrets.',
    };
  }
  if (status === 429 || rawMessage.includes('RESOURCE_EXHAUSTED')) {
    return {
      status: 429,
      message: 'Исчерпан лимит запросов к Gemini API. Попробуйте позже или выберите ключ с активным биллингом в Settings > Secrets.',
    };
  }
  return {
    status: status >= 400 && status < 600 ? status : 500,
    message: rawMessage,
  };
}

function buildContextText(context: {
  title?: string;
  map?: string;
  side?: string;
  role?: string;
  rank?: string;
  scoreline?: string;
  description?: string;
  stats?: {
    kills?: string;
    deaths?: string;
    assists?: string;
    adr?: string;
    hsPercent?: string;
  };
}): string {
  const stats = context.stats ?? {};
  const lines = [
    `Название разбора: ${context.title || 'Без названия'}`,
    `Карта: ${context.map || 'не указана'}`,
    `Сторона: ${context.side || 'не указана'}`,
    `Роль: ${context.role || 'не указана'}`,
    `Текущий ранг / ЭЛО: ${context.rank || 'не указан'}`,
    `Счёт матча / раунда: ${context.scoreline || 'не указан'}`,
  ];

  const statParts: string[] = [];
  if (stats.kills || stats.deaths || stats.assists) {
    statParts.push(`K/D/A: ${stats.kills || '—'}/${stats.deaths || '—'}/${stats.assists || '—'}`);
  }
  if (stats.adr) statParts.push(`ADR: ${stats.adr}`);
  if (stats.hsPercent) statParts.push(`HS%: ${stats.hsPercent}%`);
  if (statParts.length > 0) {
    lines.push(`Статистика: ${statParts.join(', ')}`);
  }

  if (context.description?.trim()) {
    lines.push('');
    lines.push('Описание от игрока / вопросы к тренеру:');
    lines.push(context.description.trim());
  }

  return lines.join('\n');
}

const app = express();
app.use(express.json({ limit: '28mb' }));

// ---- Freedom Pay Kazakhstan (API v1, server-side signed requests) ----
type PaidPlanId = 'premium' | 'pro';
type BillingCycleType = 'monthly' | 'annual';

const SERVER_PLAN_PRICES_KZT: Record<PaidPlanId, Record<BillingCycleType, number>> = {
  premium: { monthly: 2600, annual: 2100 * 12 },
  pro: { monthly: 5200, annual: 4200 * 12 },
};

const SERVER_PLAN_NAMES: Record<PaidPlanId, string> = {
  premium: 'Премиум',
  pro: 'Премиум Pro',
};

interface FreedomOrder {
  orderCode: string;
  planId: PaidPlanId;
  billingCycle: BillingCycleType;
  amountKzt: number;
  status: 'pending' | 'paid' | 'failed';
  paymentId?: string;
  createdAt: string;
}

const freedomOrders = new Map<string, FreedomOrder>();

function getFreedomConfig() {
  const merchantId = process.env.FREEDOM_MERCHANT_ID?.trim() || '';
  const secretKey = process.env.FREEDOM_SECRET_KEY?.trim() || '';
  const testMode = process.env.FREEDOM_TEST_MODE !== '0';
  return {
    merchantId,
    secretKey,
    testMode,
    configured: Boolean(merchantId && secretKey),
  };
}

function createFreedomSig(
  scriptName: string,
  params: Record<string, string>,
  secretKey: string
): string {
  const sortedKeys = Object.keys(params)
    .filter((k) => k !== 'pg_sig')
    .sort();
  const parts = [scriptName, ...sortedKeys.map((k) => String(params[k])), secretKey];
  return crypto.createHash('md5').update(parts.join(';'), 'utf8').digest('hex');
}

function verifyFreedomSig(
  scriptName: string,
  params: Record<string, string>,
  secretKey: string,
  receivedSig: string
): boolean {
  const expected = createFreedomSig(scriptName, params, secretKey);
  if (typeof receivedSig !== 'string' || receivedSig.length !== expected.length) {
    return false;
  }
  return crypto.timingSafeEqual(
    Buffer.from(expected, 'utf8'),
    Buffer.from(receivedSig.toLowerCase(), 'utf8')
  );
}

function extractXmlTag(xml: string, tag: string): string | null {
  const re = new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`, 'i');
  const match = xml.match(re);
  if (!match) return null;
  return match[1]
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .trim();
}

function isSafeHttpsUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'https:' && !parsed.username && !parsed.password;
  } catch {
    return false;
  }
}

function getBaseAppUrl(req: Request): string {
  const envUrl = process.env.APP_URL?.trim();
  if (envUrl && isSafeHttpsUrl(envUrl)) {
    return envUrl.replace(/\/+$/, '');
  }
  const forwardedProto = (req.headers['x-forwarded-proto'] as string | undefined)
    ?.split(',')[0]
    ?.trim();
  const proto = forwardedProto === 'https' ? 'https' : req.protocol;
  const host = (req.headers['x-forwarded-host'] as string | undefined)
    ?.split(',')[0]
    ?.trim() || req.get('host');
  return `${proto}://${host}`;
}

app.get('/robots.txt', (req: Request, res: Response) => {
  const baseUrl = getBaseAppUrl(req).replace(/[\r\n]/g, '');
  res
    .type('text/plain')
    .send(
      [
        'User-agent: *',
        'Allow: /',
        'Disallow: /api/',
        `Sitemap: ${baseUrl}/sitemap.xml`,
      ].join('\n')
    );
});

app.get('/sitemap.xml', (req: Request, res: Response) => {
  const baseUrl = getBaseAppUrl(req)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
  const today = new Date().toISOString().split('T')[0];
  res
    .type('application/xml')
    .send(
      `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url>
    <loc>${baseUrl}/</loc>
    <lastmod>${today}</lastmod>
    <changefreq>weekly</changefreq>
    <priority>1.0</priority>
  </url>
</urlset>`
    );
});

app.get('/api/payments/config', (_req: Request, res: Response) => {
  const cfg = getFreedomConfig();
  res.json({
    freedomConfigured: cfg.configured,
    freedomTestMode: cfg.testMode,
  });
});

app.post('/api/payments/freedom/create', async (req: Request, res: Response) => {
  try {
    const cfg = getFreedomConfig();
    if (!cfg.configured) {
      res.status(400).json({
        error:
          'Freedom Pay ещё не подключён. Добавьте FREEDOM_MERCHANT_ID и FREEDOM_SECRET_KEY в Settings > Secrets.',
      });
      return;
    }

    const { planId, billingCycle } = req.body as {
      planId?: string;
      billingCycle?: string;
    };

    if (planId !== 'premium' && planId !== 'pro') {
      res.status(400).json({ error: 'Некорректный тариф для оплаты.' });
      return;
    }
    const safeCycle: BillingCycleType = billingCycle === 'annual' ? 'annual' : 'monthly';
    const amountKzt = SERVER_PLAN_PRICES_KZT[planId][safeCycle];
    const orderCode = `DS-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
    const baseUrl = getBaseAppUrl(req);

    const params: Record<string, string> = {
      pg_order_id: orderCode,
      pg_merchant_id: cfg.merchantId,
      pg_amount: String(amountKzt),
      pg_currency: 'KZT',
      pg_description: `DemoScope ${SERVER_PLAN_NAMES[planId]} (${safeCycle === 'annual' ? 'год' : 'месяц'})`,
      pg_salt: crypto.randomBytes(8).toString('hex'),
      pg_result_url: `${baseUrl}/api/payments/freedom/result`,
      pg_success_url: baseUrl,
      pg_failure_url: baseUrl,
      pg_testing_mode: cfg.testMode ? '1' : '0',
      pg_language: 'ru',
    };

    params.pg_sig = createFreedomSig('init_payment.php', params, cfg.secretKey);

    const fpResp = await fetch('https://api.freedompay.kz/init_payment.php', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams(params).toString(),
    });

    const xml = await fpResp.text();
    const status = extractXmlTag(xml, 'pg_status');
    const redirectUrl = extractXmlTag(xml, 'pg_redirect_url');
    const paymentId = extractXmlTag(xml, 'pg_payment_id') || undefined;
    const errorDesc = extractXmlTag(xml, 'pg_error_description');

    if (status !== 'ok' || !redirectUrl || !isSafeHttpsUrl(redirectUrl)) {
      console.error('Freedom Pay init error:', { status, errorDesc });
      res.status(502).json({
        error:
          errorDesc || 'Freedom Pay отклонил создание платежа. Проверьте Merchant ID и Secret Key.',
      });
      return;
    }

    freedomOrders.set(orderCode, {
      orderCode,
      planId,
      billingCycle: safeCycle,
      amountKzt,
      status: 'pending',
      paymentId,
      createdAt: new Date().toISOString(),
    });

    res.json({
      orderCode,
      redirectUrl,
      amountKzt,
      testMode: cfg.testMode,
    });
  } catch (err) {
    console.error('Freedom Pay create error:', err);
    res.status(500).json({ error: 'Не удалось связаться с Freedom Pay.' });
  }
});

app.post(
  '/api/payments/freedom/result',
  express.urlencoded({ extended: false }),
  (req: Request, res: Response) => {
    const cfg = getFreedomConfig();
    if (!cfg.configured) {
      res.status(503).type('application/xml').send('<response><pg_status>error</pg_status></response>');
      return;
    }

    const body = (req.body ?? {}) as Record<string, unknown>;
    const params: Record<string, string> = {};
    for (const [k, v] of Object.entries(body)) {
      if (typeof v === 'string' || typeof v === 'number') {
        params[k] = String(v);
      }
    }

    const receivedSig = params.pg_sig || '';
    const isValid = verifyFreedomSig('result', params, cfg.secretKey, receivedSig);
    if (!isValid) {
      res
        .status(403)
        .type('application/xml')
        .send('<response><pg_status>rejected</pg_status><pg_description>Invalid signature</pg_description></response>');
      return;
    }

    const orderCode = params.pg_order_id || '';
    const order = freedomOrders.get(orderCode);
    if (!order) {
      res
        .status(404)
        .type('application/xml')
        .send('<response><pg_status>rejected</pg_status><pg_description>Order not found</pg_description></response>');
      return;
    }

    const paidAmount = Number(params.pg_amount);
    if (!Number.isFinite(paidAmount) || Math.abs(paidAmount - order.amountKzt) > 0.01) {
      res
        .status(400)
        .type('application/xml')
        .send('<response><pg_status>rejected</pg_status><pg_description>Amount mismatch</pg_description></response>');
      return;
    }

    if (params.pg_result === '1') {
      order.status = 'paid';
      order.paymentId = params.pg_payment_id || order.paymentId;
    } else {
      order.status = 'failed';
    }

    const responseParams: Record<string, string> = {
      pg_status: 'ok',
      pg_description: 'Order updated',
      pg_salt: crypto.randomBytes(8).toString('hex'),
    };
    const responseSig = createFreedomSig('result', responseParams, cfg.secretKey);

    res
      .type('application/xml')
      .send(
        `<response><pg_status>${responseParams.pg_status}</pg_status><pg_description>${responseParams.pg_description}</pg_description><pg_salt>${responseParams.pg_salt}</pg_salt><pg_sig>${responseSig}</pg_sig></response>`
      );
  }
);

app.get('/api/payments/freedom/status/:orderCode', (req: Request, res: Response) => {
  const { orderCode } = req.params;
  if (!/^DS-[A-F0-9]{8}$/.test(orderCode)) {
    res.status(400).json({ error: 'Некорректный код заказа.' });
    return;
  }
  const order = freedomOrders.get(orderCode);
  if (!order) {
    res.status(404).json({ error: 'Заказ не найден.' });
    return;
  }
  res.json({
    orderCode: order.orderCode,
    status: order.status,
    planId: order.planId,
    amountKzt: order.amountKzt,
  });
});

app.post('/api/analyze', async (req: Request, res: Response) => {
  try {
    if (!process.env.GEMINI_API_KEY) {
      res.status(500).json({
        error: 'API-ключ Gemini не настроен. Проверьте Settings > Secrets.',
      });
      return;
    }

    const { context, frames, video, tier } = req.body as {
      context?: Record<string, unknown>;
      tier?: 'free' | 'premium' | 'pro';
      frames?: Array<{
        label?: string;
        timestampSeconds?: number | null;
        mimeType?: string;
        base64?: string;
      }>;
      video?: {
        mimeType?: string;
        base64?: string;
        fileName?: string;
      } | null;
    };

    const safeTier = tier === 'pro' || tier === 'premium' ? tier : 'free';
    const frameLimit = safeTier === 'pro' ? 20 : safeTier === 'premium' ? 14 : 4;
    const thinkingLevel = safeTier === 'pro' ? 'high' : safeTier === 'premium' ? 'medium' : 'low';

    const safeFrames = Array.isArray(frames) ? frames.slice(0, frameLimit) : [];
    const description = typeof context?.description === 'string' ? context.description.trim() : '';

    if (!video?.base64 && safeFrames.length === 0 && description.length < 15) {
      res.status(400).json({
        error: 'Загрузите видео/скриншоты или подробно опишите ситуацию (минимум 15 символов).',
      });
      return;
    }

    const inputBlocks: Array<
      | { type: 'text'; text: string }
      | { type: 'image'; mime_type: string; data: string }
      | { type: 'video'; mime_type: string; data: string }
    > = [];

    if (video?.base64 && video?.mimeType) {
      inputBlocks.push({
        type: 'video',
        mime_type: video.mimeType,
        data: video.base64,
      });
      inputBlocks.push({
        type: 'text',
        text: `Прикреплён видеоклип CS2 (${video.fileName || 'clip'}). Проанализируй движение, прицел, радар, тайминги, решения и все ошибки с точными таймкодами MM:SS.`,
      });
    }

    for (const frame of safeFrames) {
      if (frame.base64 && frame.mimeType) {
        const tsText =
          typeof frame.timestampSeconds === 'number'
            ? `таймкод ${Math.floor(frame.timestampSeconds / 60)
                .toString()
                .padStart(2, '0')}:${Math.floor(frame.timestampSeconds % 60)
                .toString()
                .padStart(2, '0')} (${Math.floor(frame.timestampSeconds)} сек)`
            : frame.label || 'скриншот';
        inputBlocks.push({
          type: 'text',
          text: `Кадр: ${tsText}`,
        });
        inputBlocks.push({
          type: 'image',
          mime_type: frame.mimeType,
          data: frame.base64,
        });
      }
    }

    inputBlocks.push({
      type: 'text',
      text: `${buildContextText(context ?? {})}\n\nВыполни полный тренерский разбор: оцени общую игру, геймсенс, 6 характеристик (ключи строго: game_sense, positioning, aim_crosshair, timing, utility, economy_team), выпиши ВСЕ найденные ошибки с объяснениями и решениями, сильные стороны и 7-дневный план тренировок.`,
    });

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      system_instruction: COACH_SYSTEM_INSTRUCTION,
      input: inputBlocks,
      generation_config: {
        thinking_level: thinkingLevel,
      },
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: ANALYSIS_SCHEMA,
      },
      store: false,
    });

    const rawText = interaction.output_text?.trim();
    if (!rawText) {
      res.status(502).json({ error: 'Модель вернула пустой ответ. Попробуйте ещё раз.' });
      return;
    }

    let parsed;
    try {
      parsed = JSON.parse(rawText);
    } catch {
      res.status(502).json({ error: 'Не удалось разобрать ответ анализа. Попробуйте повторить запрос.' });
      return;
    }

    res.json({ result: parsed });
  } catch (err) {
    const formatted = formatApiError(err);
    console.error('Analyze error:', err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

app.post('/api/coach-chat', async (req: Request, res: Response) => {
  try {
    if (!process.env.GEMINI_API_KEY) {
      res.status(500).json({ error: 'API-ключ Gemini не настроен.' });
      return;
    }

    const { context, analysis, history, question } = req.body as {
      context?: Record<string, unknown>;
      analysis?: Record<string, unknown>;
      history?: Array<{ role: 'user' | 'coach'; text: string }>;
      question?: string;
    };

    const trimmedQuestion = question?.trim() || '';
    if (!trimmedQuestion) {
      res.status(400).json({ error: 'Введите вопрос тренеру.' });
      return;
    }

    const safeHistory = Array.isArray(history) ? history.slice(-10) : [];
    const transcript = safeHistory
      .map((m) => `${m.role === 'user' ? 'Игрок' : 'Тренер'}: ${m.text}`)
      .join('\n');

    const prompt = [
      'Контекст текущего матча/разбора CS2:',
      buildContextText(context ?? {}),
      '',
      'Итоги уже проведённого разбора (JSON):',
      JSON.stringify(analysis ?? {}),
      transcript ? `\nПредыдущая переписка:\n${transcript}` : '',
      `\nНовый вопрос игрока: ${trimmedQuestion}`,
      '\nОтветь кратко, предметно и по делу как тренер по CS2 (без воды, конкретные тактические советы, ориентиры на карте, настройки или упражнения).',
    ]
      .filter(Boolean)
      .join('\n');

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      system_instruction:
        'Ты — тренер по Counter-Strike 2. Отвечай прямо, конкретно и на русском языке, опираясь на разбор игрока. Никакой воды и общих фраз. Форматируй ответ короткими абзацами или лаконичным списком без лишних звёздочек markdown.',
      input: prompt,
      generation_config: {
        thinking_level: 'low',
      },
      store: false,
    });

    const answer = interaction.output_text?.trim();
    if (!answer) {
      res.status(502).json({ error: 'Пустой ответ тренера. Попробуйте переформулировать вопрос.' });
      return;
    }

    res.json({ answer });
  } catch (err) {
    const formatted = formatApiError(err);
    console.error('Coach chat error:', err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

async function addDirToZip(zip: JSZip, dirPath: string, zipPrefix: string) {
  const entries = fs.readdirSync(dirPath, { withFileTypes: true });
  for (const entry of entries) {
    if (entry.name === 'node_modules' || entry.name === 'dist' || entry.name === '.git' || entry.name === '.env') {
      continue;
    }
    const fullPath = path.join(dirPath, entry.name);
    const relPath = zipPrefix ? `${zipPrefix}/${entry.name}` : entry.name;
    if (entry.isDirectory()) {
      await addDirToZip(zip, fullPath, relPath);
    } else if (entry.isFile()) {
      zip.file(relPath, fs.readFileSync(fullPath));
    }
  }
}

app.get('/api/download-app', async (_req: Request, res: Response) => {
  try {
    const zip = new JSZip();
    const rootFiles = [
      'index.html',
      'package.json',
      'tsconfig.json',
      'vite.config.ts',
      'server.ts',
      '.env.example',
      'metadata.json',
    ];

    for (const file of rootFiles) {
      const fullPath = path.join(__dirname, file);
      if (fs.existsSync(fullPath)) {
        zip.file(file, fs.readFileSync(fullPath));
      }
    }

    const srcDir = path.join(__dirname, 'src');
    if (fs.existsSync(srcDir)) {
      await addDirToZip(zip, srcDir, 'src');
    }

    const readme = [
      '# DemoScope — Разбор игры Counter-Strike 2',
      '',
      'Локальная версия приложения DemoScope с 2D и 3D картой ошибок, поддержкой видео до 5 ГБ и планом тренировок.',
      '',
      '## Быстрый запуск',
      '',
      '1. Установите Node.js 20 или новее (https://nodejs.org/).',
      '2. В папке проекта выполните:',
      '   npm install',
      '3. Скопируйте файл `.env.example` в `.env` и укажите свой `GEMINI_API_KEY`.',
      '4. Запустите приложение:',
      '   npm run dev',
      '5. Откройте в браузере http://localhost:3000',
      '',
      'Примечание: все ваши сохранённые отчёты хранятся локально в браузере (localStorage).',
    ].join('\n');
    zip.file('README.md', readme);

    const buffer = await zip.generateAsync({
      type: 'nodebuffer',
      compression: 'DEFLATE',
      compressionOptions: { level: 6 },
    });

    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', 'attachment; filename="DemoScope-CS2.zip"');
    res.setHeader('Content-Length', String(buffer.length));
    res.send(buffer);
  } catch (err) {
    console.error('Download archive error:', err);
    res.status(500).json({ error: 'Не удалось собрать архив DemoScope.' });
  }
});

async function startServer() {
  if (process.env.NODE_ENV === 'production') {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`DemoScope server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
