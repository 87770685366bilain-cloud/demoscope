export type CS2Map =
  | 'Mirage'
  | 'Dust II'
  | 'Inferno'
  | 'Nuke'
  | 'Ancient'
  | 'Anubis'
  | 'Vertigo'
  | 'Train'
  | 'Overpass'
  | 'Другая / не указана';

export type CS2Side = 'CT' | 'T' | 'Обе стороны';

export type CS2Role =
  | 'Рифлер / Энтри'
  | 'Снайпер (AWP)'
  | 'Опорник (Anchor)'
  | 'Люркер'
  | 'Капитан (IGL)'
  | 'Универсал';

export type MistakeSeverity = 'critical' | 'major' | 'minor';

export type MistakeCategory =
  | 'game_sense'
  | 'positioning'
  | 'aim_crosshair'
  | 'timing'
  | 'utility'
  | 'economy_team';

export interface DimensionScore {
  key: MistakeCategory;
  label: string;
  score: number;
  comment: string;
}

export interface GameplayMistake {
  id: string;
  title: string;
  severity: MistakeSeverity;
  category: MistakeCategory;
  categoryLabel: string;
  timestamp: string;
  timestampSeconds: number | null;
  whatHappened: string;
  whyItMatters: string;
  howToFix: string;
  zoneName?: string;
  mapX?: number | null;
  mapY?: number | null;
  enemyX?: number | null;
  enemyY?: number | null;
  elevation?: number | null;
}

export interface TrainingDrill {
  day: string;
  focus: string;
  drill: string;
  duration: string;
}

export interface CS2AnalysisResult {
  summary: string;
  overallScore: number;
  estimatedLevel: string;
  gameSenseVerdict: string;
  inputBasisNote: string;
  dimensions: DimensionScore[];
  mistakes: GameplayMistake[];
  strengths: string[];
  trainingPlan: TrainingDrill[];
  priorityHabit: string;
}

export interface MatchContext {
  title: string;
  map: CS2Map;
  side: CS2Side;
  role: CS2Role;
  rank: string;
  scoreline: string;
  description: string;
  stats: {
    kills?: string;
    deaths?: string;
    assists?: string;
    adr?: string;
    hsPercent?: string;
  };
}

export interface AttachedFrame {
  id: string;
  label: string;
  timestampSeconds: number | null;
  mimeType: string;
  dataUrl: string;
  base64: string;
  source: 'screenshot' | 'extracted_frame';
}

export interface SavedAnalysis {
  id: string;
  createdAt: string;
  context: MatchContext;
  mediaKind: 'video' | 'frames' | 'text';
  mediaCount: number;
  thumbnails: string[];
  result: CS2AnalysisResult;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'coach';
  text: string;
}

export type AppView = 'analyze' | 'report' | 'history' | 'perks' | 'guide' | 'pricing';

export type PlanId = 'free' | 'premium' | 'pro';
export type BillingCycle = 'monthly' | 'annual';

export interface PlanConfig {
  id: PlanId;
  name: string;
  audience: string;
  priceMonthly: number;
  priceAnnualPerMonth: number;
  priceKztMonthly: number;
  priceKztAnnualPerMonth: number;
  maxAnalyses: number | null; // null = unlimited
  maxFileSizeBytes: number;
  maxFileSizeLabel: string;
  maxFrames: number;
  visibleMistakesLimit: number | null; // null = unlimited
  allow3DMap: boolean;
  allowCoachChat: boolean;
  allowReportExport: boolean;
  allowAppDownload: boolean;
  allowCrosshairAndCfg: boolean;
  allowProTools: boolean;
  allowCompareReports: boolean;
  deepAnalysis: boolean;
  highlights: string[];
}

export type CurrencyDisplay = 'KZT' | 'RUB' | 'BOTH';

export interface PaymentSettings {
  recipientName: string;
  kaspiPhone: string;
  kaspiPayUrl: string;
  visaCheckoutUrl: string;
  donationAlertsUrl: string;
  currencyDisplay: CurrencyDisplay;
}

export type PaymentMethod = 'visa' | 'kaspi';
export type PaymentRequestStatus = 'pending' | 'approved' | 'rejected';

export interface PaymentRequest {
  id: string;
  orderCode: string;
  planId: PlanId;
  billingCycle: BillingCycle;
  amountRub: number;
  amountKzt: number;
  method: PaymentMethod;
  payerContact: string;
  status: PaymentRequestStatus;
  createdAt: string;
}

export const PLANS: Record<PlanId, PlanConfig> = {
  free: {
    id: 'free',
    name: 'Базовый',
    audience: 'Для первого теста сервиса',
    priceMonthly: 0,
    priceAnnualPerMonth: 0,
    priceKztMonthly: 0,
    priceKztAnnualPerMonth: 0,
    maxAnalyses: 1,
    maxFileSizeBytes: 500 * 1024 * 1024,
    maxFileSizeLabel: '500 МБ',
    maxFrames: 4,
    visibleMistakesLimit: 3,
    allow3DMap: false,
    allowCoachChat: false,
    allowReportExport: false,
    allowAppDownload: false,
    allowCrosshairAndCfg: false,
    allowProTools: false,
    allowCompareReports: false,
    deepAnalysis: false,
    highlights: [
      '1 бесплатный разбор раунда или клипа',
      'Видео до 500 МБ и до 4 ключевых кадров',
      'Показ первых 3 ошибок из отчёта',
      '2D тактическая схема позиций',
      'Доступ к справочнику типовых ошибок',
    ],
  },
  premium: {
    id: 'premium',
    name: 'Премиум',
    audience: 'Для регулярного роста в Premier и Faceit',
    priceMonthly: 490,
    priceAnnualPerMonth: 390,
    priceKztMonthly: 2600,
    priceKztAnnualPerMonth: 2100,
    maxAnalyses: null,
    maxFileSizeBytes: 5 * 1024 * 1024 * 1024,
    maxFileSizeLabel: '5 ГБ',
    maxFrames: 14,
    visibleMistakesLimit: null,
    allow3DMap: true,
    allowCoachChat: true,
    allowReportExport: true,
    allowAppDownload: false,
    allowCrosshairAndCfg: true,
    allowProTools: false,
    allowCompareReports: false,
    deepAnalysis: false,
    highlights: [
      'Безлимитные разборы матчей и клипов',
      'Видео до 5 ГБ, выбор отрезка и до 14 кадров',
      'Полный список всех ошибок без ограничений',
      'Интерактивная 3D арена с векторами угроз',
      'Чат с тренером по каждому разбору',
      'Выгрузка отчёта в автономный HTML и JSON',
      'Конструктор прицела CS2 и генератор autoexec.cfg',
    ],
  },
  pro: {
    id: 'pro',
    name: 'Премиум Pro',
    audience: 'Для капитанов, команд и гринда до Faceit 10',
    priceMonthly: 990,
    priceAnnualPerMonth: 790,
    priceKztMonthly: 5200,
    priceKztAnnualPerMonth: 4200,
    maxAnalyses: null,
    maxFileSizeBytes: 5 * 1024 * 1024 * 1024,
    maxFileSizeLabel: '5 ГБ',
    maxFrames: 20,
    visibleMistakesLimit: null,
    allow3DMap: true,
    allowCoachChat: true,
    allowReportExport: true,
    allowAppDownload: true,
    allowCrosshairAndCfg: true,
    allowProTools: true,
    allowCompareReports: true,
    deepAnalysis: true,
    highlights: [
      'Всё из тарифа «Премиум»',
      'Глубокий режим анализа и максимум — до 20 кадров',
      'Калькулятор экономики раунда CS2 (loss-bonus)',
      'Интерактивный таймер разминки перед матчем',
      'Сравнение двух разборов в истории по 6 метрикам',
      'Скачивание локальной версии DemoScope (ZIP)',
    ],
  },
};

export const CATEGORY_LABELS: Record<MistakeCategory, string> = {
  game_sense: 'Геймсенс',
  positioning: 'Позиция',
  aim_crosshair: 'Прицел и аим',
  timing: 'Тайминг',
  utility: 'Гранаты',
  economy_team: 'Экономика и команда',
};

export const SEVERITY_LABELS: Record<MistakeSeverity, string> = {
  critical: 'Критичная',
  major: 'Важная',
  minor: 'Мелкая',
};

export const CS2_MAPS: CS2Map[] = [
  'Mirage',
  'Dust II',
  'Inferno',
  'Nuke',
  'Ancient',
  'Anubis',
  'Vertigo',
  'Train',
  'Overpass',
  'Другая / не указана',
];

export const CS2_ROLES: CS2Role[] = [
  'Рифлер / Энтри',
  'Снайпер (AWP)',
  'Опорник (Anchor)',
  'Люркер',
  'Капитан (IGL)',
  'Универсал',
];
