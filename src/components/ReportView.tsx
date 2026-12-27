import { useMemo, useRef, useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  Download,
  FileCode2,
  Loader2,
  Lock,
  MapPin,
  Play,
  Send,
  X,
  AlertCircle,
} from 'lucide-react';
import { RadarChart } from './RadarChart';
import { MistakeSpatialViewer } from './MistakeSpatialViewer';
import {
  CATEGORY_LABELS,
  PLANS,
  SEVERITY_LABELS,
  type ChatMessage,
  type MistakeCategory,
  type MistakeSeverity,
  type PlanId,
  type SavedAnalysis,
} from '../types';
import { formatTimestamp } from '../utils/media';
import {
  downloadDemoScopeApp,
  downloadReportHtml,
  downloadReportJson,
} from '../utils/export';

interface ReportViewProps {
  analysis: SavedAnalysis;
  activeVideoUrl: string | null;
  currentPlan: PlanId;
  onNewAnalysis: () => void;
  onOpenPricing: (reason: string) => void;
}

const SEVERITY_TEXT: Record<MistakeSeverity, string> = {
  critical: 'text-[#F07175]',
  major: 'text-[#E5A024]',
  minor: 'text-[#7AB3E8]',
};

const SCORE_BAR_COLOR = (score: number): string => {
  if (score >= 75) return 'bg-[#30A46C]';
  if (score >= 55) return 'bg-[#E5A024]';
  return 'bg-[#E5484D]';
};

export function ReportView({
  analysis,
  activeVideoUrl,
  currentPlan,
  onNewAnalysis,
  onOpenPricing,
}: ReportViewProps) {
  const { result, context, thumbnails } = analysis;
  const plan = PLANS[currentPlan];
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const spatialRef = useRef<HTMLDivElement | null>(null);

  const [selectedMistakeId, setSelectedMistakeId] = useState<string | null>(
    result.mistakes[0]?.id ?? null
  );
  const [severityFilter, setSeverityFilter] = useState<'all' | MistakeSeverity>('all');
  const [categoryFilter, setCategoryFilter] = useState<'all' | MistakeCategory>('all');
  const [lightboxImage, setLightboxImage] = useState<string | null>(null);
  const [isDownloadingApp, setIsDownloadingApp] = useState(false);
  const [downloadError, setDownloadError] = useState<string | null>(null);

  const [chatHistory, setChatHistory] = useState<ChatMessage[]>([]);
  const [question, setQuestion] = useState('');
  const [isSendingChat, setIsSendingChat] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);

  const handleDownloadApp = async () => {
    setDownloadError(null);
    setIsDownloadingApp(true);
    try {
      await downloadDemoScopeApp();
    } catch (err) {
      setDownloadError(err instanceof Error ? err.message : 'Не удалось скачать DemoScope.');
    } finally {
      setIsDownloadingApp(false);
    }
  };

  const focusMistakeOnMap = (id: string) => {
    setSelectedMistakeId(id);
    spatialRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  const counts = useMemo(() => {
    const c = { critical: 0, major: 0, minor: 0 };
    for (const m of result.mistakes) {
      if (m.severity === 'critical') c.critical++;
      else if (m.severity === 'major') c.major++;
      else c.minor++;
    }
    return c;
  }, [result.mistakes]);

  const filteredMistakes = useMemo(() => {
    return result.mistakes.filter((m) => {
      if (severityFilter !== 'all' && m.severity !== severityFilter) return false;
      if (categoryFilter !== 'all' && m.category !== categoryFilter) return false;
      return true;
    });
  }, [result.mistakes, severityFilter, categoryFilter]);

  const seekToTimestamp = (seconds: number | null) => {
    if (seconds === null || !videoRef.current) return;
    videoRef.current.currentTime = Math.max(0, seconds);
    videoRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
    void videoRef.current.play().catch(() => {
      // Ignore autoplay rejection
    });
  };

  const askCoach = async (promptText: string) => {
    const trimmed = promptText.trim();
    if (!trimmed || isSendingChat) return;

    setChatError(null);
    const userMsg: ChatMessage = {
      id: crypto.randomUUID(),
      role: 'user',
      text: trimmed,
    };
    const nextHistory = [...chatHistory, userMsg];
    setChatHistory(nextHistory);
    setQuestion('');
    setIsSendingChat(true);

    try {
      const resp = await fetch('/api/coach-chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          context,
          analysis: result,
          history: chatHistory,
          question: trimmed,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        throw new Error(data.error || 'Не удалось получить ответ тренера.');
      }
      setChatHistory([
        ...nextHistory,
        {
          id: crypto.randomUUID(),
          role: 'coach',
          text: String(data.answer),
        },
      ]);
    } catch (err) {
      setChatError(err instanceof Error ? err.message : 'Ошибка соединения с сервером.');
    } finally {
      setIsSendingChat(false);
    }
  };

  const handleChatSubmit = (e: FormEvent) => {
    e.preventDefault();
    void askCoach(question);
  };

  const quickQuestions = [
    'Какую одну ошибку исправить первой?',
    'Как лучше отыграть этот раунд по таймингам?',
    'Какие настройки радара и прицела подойдут?',
  ];

  const metaParts = [
    context.map,
    context.side,
    context.role,
    context.rank || null,
    context.scoreline || null,
  ].filter(Boolean);

  return (
    <div className="space-y-12">
      {/* Header & Summary */}
      <section className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <button
            type="button"
            onClick={onNewAnalysis}
            className="inline-flex items-center gap-1.5 text-sm text-[#8B95A5] hover:text-[#ECEFF4] transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
            Новый разбор
          </button>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                if (!plan.allowReportExport) {
                  onOpenPricing('Экспорт отчёта в HTML доступен на тарифах «Премиум» и «Премиум Pro».');
                  return;
                }
                downloadReportHtml(analysis);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#D4DAE3] bg-[#14171C] hover:bg-[#1E232C] border border-[#262C36] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {plan.allowReportExport ? (
                <Download className="w-3.5 h-3.5 text-[#E5A024]" />
              ) : (
                <Lock className="w-3.5 h-3.5 text-[#6E7785]" />
              )}
              Отчёт HTML
            </button>
            <button
              type="button"
              onClick={() => {
                if (!plan.allowReportExport) {
                  onOpenPricing('Экспорт данных в JSON доступен на тарифах «Премиум» и «Премиум Pro».');
                  return;
                }
                downloadReportJson(analysis);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#D4DAE3] bg-[#14171C] hover:bg-[#1E232C] border border-[#262C36] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {plan.allowReportExport ? (
                <FileCode2 className="w-3.5 h-3.5 text-[#8B95A5]" />
              ) : (
                <Lock className="w-3.5 h-3.5 text-[#6E7785]" />
              )}
              JSON
            </button>
            <button
              type="button"
              disabled={isDownloadingApp}
              onClick={() => {
                if (!plan.allowAppDownload) {
                  onOpenPricing('Скачивание локальной версии DemoScope (ZIP) входит в тариф «Премиум Pro».');
                  return;
                }
                void handleDownloadApp();
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#0D0F12] bg-[#E5A024] hover:bg-[#F0B23E] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
            >
              {isDownloadingApp ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : plan.allowAppDownload ? (
                <Download className="w-3.5 h-3.5" />
              ) : (
                <Lock className="w-3.5 h-3.5" />
              )}
              Скачать DemoScope
            </button>
          </div>
        </div>
        {downloadError && (
          <div className="flex items-start gap-2 p-3 rounded-lg bg-[#E5484D]/10 border border-[#E5484D]/30 text-xs text-[#F59B9E]">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{downloadError}</span>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 pb-8 border-b border-[#222831]">
          <div className="lg:col-span-8 space-y-4">
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[#8B95A5]">
              {metaParts.map((part, idx) => (
                <span key={`${part}-${idx}`} className="inline-flex items-center gap-2.5">
                  {idx > 0 && <span aria-hidden="true">·</span>}
                  <span>{part}</span>
                </span>
              ))}
            </div>
            <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-[#ECEFF4] [text-wrap:balance]">
              {context.title || `Разбор игры — ${context.map}`}
            </h1>
            <p className="text-base text-[#D4DAE3] leading-relaxed max-w-3xl">
              {result.summary}
            </p>
            <p className="text-xs text-[#7D8796] leading-relaxed">
              Основа оценки: {result.inputBasisNote}
            </p>
          </div>

          <div className="lg:col-span-4 flex flex-col justify-between p-6 rounded-xl bg-[#14171C] border border-[#262C36] gap-4">
            <div className="flex items-baseline justify-between gap-4">
              <span className="text-xs font-medium text-[#8B95A5]">Общая оценка</span>
              <span className="text-4xl font-semibold font-mono tabular-nums text-[#E5A024]">
                {result.overallScore}
                <span className="text-base text-[#6E7785] font-normal"> / 100</span>
              </span>
            </div>
            <div className="space-y-1 pt-3 border-t border-[#222831]">
              <p className="text-xs text-[#8B95A5]">Ориентировочный уровень</p>
              <p className="text-sm font-medium text-[#ECEFF4]">{result.estimatedLevel}</p>
            </div>
            <div className="grid grid-cols-3 gap-2 pt-3 border-t border-[#222831] text-center">
              <div>
                <p className="text-lg font-mono tabular-nums font-semibold text-[#F07175]">
                  {counts.critical}
                </p>
                <p className="text-[11px] text-[#7D8796]">Критичных</p>
              </div>
              <div>
                <p className="text-lg font-mono tabular-nums font-semibold text-[#E5A024]">
                  {counts.major}
                </p>
                <p className="text-[11px] text-[#7D8796]">Важных</p>
              </div>
              <div>
                <p className="text-lg font-mono tabular-nums font-semibold text-[#7AB3E8]">
                  {counts.minor}
                </p>
                <p className="text-[11px] text-[#7D8796]">Мелких</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Game Sense Verdict + Priority Habit */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        <div className="lg:col-span-8 space-y-3">
          <h2 className="text-xl font-semibold text-[#ECEFF4]">Вердикт по геймсенсу</h2>
          <p className="text-sm sm:text-[15px] text-[#D4DAE3] leading-relaxed">
            {result.gameSenseVerdict}
          </p>
        </div>
        <div className="lg:col-span-4 p-5 rounded-xl bg-[#14171C] border border-[#262C36] space-y-2 self-start">
          <p className="text-xs font-medium text-[#E5A024]">Привычка №1 на исправление</p>
          <p className="text-sm text-[#ECEFF4] leading-relaxed">{result.priorityHabit}</p>
        </div>
      </section>

      {/* 6 Dimensions Radar + Bars */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center py-8 border-t border-b border-[#222831]">
        <div className="lg:col-span-5">
          <RadarChart dimensions={result.dimensions} />
        </div>
        <div className="lg:col-span-7 space-y-5">
          <h2 className="text-xl font-semibold text-[#ECEFF4]">Профиль по шести показателям</h2>
          <div className="space-y-4">
            {result.dimensions.map((dim) => (
              <div key={dim.key} className="space-y-1.5">
                <div className="flex items-baseline justify-between gap-4 text-sm">
                  <span className="font-medium text-[#ECEFF4]">{dim.label}</span>
                  <span className="font-mono tabular-nums font-semibold text-[#E5A024]">
                    {dim.score}
                  </span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-[#1E232C] overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${SCORE_BAR_COLOR(dim.score)}`}
                    style={{ width: `${Math.max(4, Math.min(100, dim.score))}%` }}
                  />
                </div>
                <p className="text-xs text-[#8B95A5] leading-relaxed">{dim.comment}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Interactive 2D / 3D Tactical Mistake Map */}
      <div ref={spatialRef}>
        <MistakeSpatialViewer
          mapName={context.map}
          mistakes={result.mistakes}
          selectedId={selectedMistakeId}
          onSelect={setSelectedMistakeId}
          allow3D={plan.allow3DMap}
          onUpgradeNeeded={onOpenPricing}
        />
      </div>

      {/* Synced Video / Frame Gallery */}
      {(activeVideoUrl || thumbnails.length > 0) && (
        <section className="space-y-4">
          <h2 className="text-xl font-semibold text-[#ECEFF4]">Материалы разбора</h2>
          {activeVideoUrl && (
            <div className="rounded-xl overflow-hidden border border-[#262C36] bg-black">
              <video
                ref={videoRef}
                src={activeVideoUrl}
                controls
                playsInline
                className="w-full max-h-[420px]"
              />
            </div>
          )}
          {thumbnails.length > 0 && (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3">
              {thumbnails.map((src, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => setLightboxImage(src)}
                  className="rounded-lg overflow-hidden border border-[#262C36] hover:border-[#E5A024] transition-colors aspect-video bg-[#14171C] cursor-pointer"
                >
                  <img
                    src={src}
                    alt={`Кадр ${i + 1}`}
                    className="w-full h-full object-cover"
                  />
                </button>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Mistakes List */}
      <section className="space-y-6">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-xl font-semibold text-[#ECEFF4]">
              Найденные ошибки{' '}
              <span className="font-mono tabular-nums text-[#8B95A5] font-normal text-base">
                ({filteredMistakes.length})
              </span>
            </h2>
            <p className="text-sm text-[#8B95A5]">
              {activeVideoUrl
                ? 'Нажмите на таймкод, чтобы перемотать видео на момент ошибки.'
                : 'Отсортированы от самых опасных, отдающих раунды, к мелким.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-1 p-1 bg-[#14171C] border border-[#262C36] rounded-lg">
              {(['all', 'critical', 'major', 'minor'] as const).map((sev) => (
                <button
                  key={sev}
                  type="button"
                  onClick={() => setSeverityFilter(sev)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    severityFilter === sev
                      ? 'bg-[#252B36] text-[#ECEFF4]'
                      : 'text-[#8B95A5] hover:text-[#ECEFF4]'
                  }`}
                >
                  {sev === 'all' ? 'Все' : SEVERITY_LABELS[sev]}
                </button>
              ))}
            </div>

            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value as 'all' | MistakeCategory)}
              aria-label="Фильтр по категории"
              className="px-3 py-2 text-xs bg-[#14171C] border border-[#262C36] rounded-lg text-[#ECEFF4] focus:outline-none focus:border-[#E5A024]"
            >
              <option value="all">Все категории</option>
              {Object.entries(CATEGORY_LABELS).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {filteredMistakes.length === 0 ? (
          <div className="py-10 text-center rounded-xl border border-[#262C36] bg-[#14171C]">
            <p className="text-sm text-[#9AA4B2]">По выбранным фильтрам ошибок нет.</p>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="divide-y divide-[#222831] border-t border-b border-[#222831]">
              {(plan.visibleMistakesLimit !== null
                ? filteredMistakes.slice(0, plan.visibleMistakesLimit)
                : filteredMistakes
              ).map((mistake, idx) => (
                <article key={mistake.id || idx} className="py-6 space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-[#8B95A5]">
                        <span className="font-mono tabular-nums text-[#6E7785]">
                          {String(idx + 1).padStart(2, '0')}.
                        </span>
                        <span className={`font-medium ${SEVERITY_TEXT[mistake.severity]}`}>
                          {SEVERITY_LABELS[mistake.severity]}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{CATEGORY_LABELS[mistake.category] || mistake.categoryLabel}</span>
                        <span aria-hidden="true">·</span>
                        {mistake.timestampSeconds !== null && activeVideoUrl ? (
                          <button
                            type="button"
                            onClick={() => seekToTimestamp(mistake.timestampSeconds)}
                            className="inline-flex items-center gap-1 font-mono tabular-nums text-[#E5A024] hover:text-[#F0B23E] cursor-pointer"
                          >
                            <Play className="w-3 h-3" />
                            {formatTimestamp(mistake.timestampSeconds)}
                          </button>
                        ) : (
                          <span className="font-mono tabular-nums text-[#9AA4B2]">
                            {mistake.timestamp || 'Ситуация'}
                          </span>
                        )}
                      </div>
                      <h3 className="text-lg font-semibold text-[#ECEFF4]">{mistake.title}</h3>
                    </div>

                    <button
                      type="button"
                      onClick={() => focusMistakeOnMap(mistake.id)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#E5A024] bg-[#14171C] hover:bg-[#1E232C] border border-[#262C36] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <MapPin className="w-3.5 h-3.5" />
                      На карте 2D / 3D
                    </button>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                    <div className="space-y-1">
                      <h4 className="text-xs font-medium text-[#8B95A5]">Что произошло</h4>
                      <p className="text-sm text-[#D4DAE3] leading-relaxed">{mistake.whatHappened}</p>
                    </div>
                    <div className="space-y-1">
                      <h4 className="text-xs font-medium text-[#8B95A5]">Почему это наказывается</h4>
                      <p className="text-sm text-[#D4DAE3] leading-relaxed">{mistake.whyItMatters}</p>
                    </div>
                    <div className="space-y-1">
                      <h4 className="text-xs font-medium text-[#E5A024]">Как исправить</h4>
                      <p className="text-sm text-[#ECEFF4] leading-relaxed">{mistake.howToFix}</p>
                    </div>
                  </div>
                </article>
              ))}
            </div>

            {plan.visibleMistakesLimit !== null && filteredMistakes.length > plan.visibleMistakesLimit && (
              <div className="p-6 rounded-xl border border-[#E5A024]/40 bg-[#14171C] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <p className="text-sm font-semibold text-[#ECEFF4]">
                    Скрыто ещё {filteredMistakes.length - plan.visibleMistakesLimit} ошибок из этого разбора
                  </p>
                  <p className="text-xs text-[#9AA4B2]">
                    На тарифе «Базовый» показаны только первые 3. Подключите «Премиум», чтобы открыть полный список и 3D-арену.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onOpenPricing('Откройте все ошибки из отчёта в тарифе «Премиум».')}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-semibold text-[#0D0F12] bg-[#E5A024] hover:bg-[#F0B23E] rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Lock className="w-3.5 h-3.5" />
                  Открыть все ошибки
                </button>
              </div>
            )}
          </div>
        )}
      </section>

      {/* Strengths + 7-Day Plan */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        <div className="lg:col-span-4 space-y-4">
          <h2 className="text-xl font-semibold text-[#ECEFF4]">Сильные стороны</h2>
          <ul className="space-y-3">
            {result.strengths.map((s, idx) => (
              <li
                key={idx}
                className="p-4 rounded-xl bg-[#14171C] border border-[#262C36] text-sm text-[#D4DAE3] leading-relaxed"
              >
                <span className="block text-xs font-medium text-[#30A46C] mb-1">
                  Плюс {String(idx + 1).padStart(2, '0')}
                </span>
                {s}
              </li>
            ))}
          </ul>
        </div>

        <div className="lg:col-span-8 space-y-4">
          <h2 className="text-xl font-semibold text-[#ECEFF4]">План тренировок на 7 дней</h2>
          <div className="overflow-x-auto rounded-xl border border-[#262C36] bg-[#14171C]">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-[#262C36] text-xs text-[#8B95A5]">
                  <th className="py-3 px-4 font-medium whitespace-nowrap">День</th>
                  <th className="py-3 px-4 font-medium">Фокус</th>
                  <th className="py-3 px-4 font-medium">Упражнение</th>
                  <th className="py-3 px-4 font-medium text-right whitespace-nowrap">Время</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#222831]">
                {result.trainingPlan.map((step, idx) => (
                  <tr key={idx} className="hover:bg-[#191D24] transition-colors">
                    <td className="py-3 px-4 font-mono tabular-nums text-[#E5A024] whitespace-nowrap align-top">
                      {step.day}
                    </td>
                    <td className="py-3 px-4 font-medium text-[#ECEFF4] align-top">
                      {step.focus}
                    </td>
                    <td className="py-3 px-4 text-[#B8C0CC] leading-relaxed align-top">
                      {step.drill}
                    </td>
                    <td className="py-3 px-4 font-mono tabular-nums text-right text-[#8B95A5] whitespace-nowrap align-top">
                      {step.duration}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* Interactive Coach Follow-Up Chat */}
      <section className="pt-8 border-t border-[#222831] space-y-5">
        <div className="space-y-1">
          <h2 className="text-xl font-semibold text-[#ECEFF4]">Спросить тренера по этому разбору</h2>
          <p className="text-sm text-[#8B95A5]">
            Уточните любую ошибку, попросите разбор альтернативного выхода или совет по позиции на карте.
          </p>
        </div>

        {!plan.allowCoachChat ? (
          <div className="p-6 rounded-xl border border-[#262C36] bg-[#14171C] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <p className="text-sm font-semibold text-[#ECEFF4]">
                Чат с тренером доступен в «Премиум» и «Премиум Pro»
              </p>
              <p className="text-xs text-[#9AA4B2]">
                Задавайте любые вопросы по ошибкам, таймингам и позициям прямо под своим отчётом.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onOpenPricing('Подключите «Премиум», чтобы задавать вопросы тренеру.')}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-semibold text-[#0D0F12] bg-[#E5A024] hover:bg-[#F0B23E] rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Lock className="w-3.5 h-3.5" />
              Подключить Премиум
            </button>
          </div>
        ) : (
          <>
            <div className="flex flex-wrap gap-2">
              {quickQuestions.map((q) => (
                <button
                  key={q}
                  type="button"
                  disabled={isSendingChat}
                  onClick={() => void askCoach(q)}
                  className="px-3.5 py-2 text-xs text-[#D4DAE3] bg-[#14171C] hover:bg-[#1C2129] border border-[#262C36] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                >
                  {q}
                </button>
              ))}
            </div>

            {chatHistory.length > 0 && (
              <div className="space-y-4 py-2">
                {chatHistory.map((msg) => (
                  <div
                    key={msg.id}
                    className={`p-4 rounded-xl border ${
                      msg.role === 'user'
                        ? 'bg-[#191E26] border-[#2C3442] ml-auto max-w-2xl'
                        : 'bg-[#14171C] border-[#262C36] mr-auto max-w-3xl'
                    }`}
                  >
                    <p className="text-xs font-medium mb-1.5 text-[#8B95A5]">
                      {msg.role === 'user' ? 'Вы' : 'Тренер'}
                    </p>
                    <p className="text-sm text-[#ECEFF4] whitespace-pre-line leading-relaxed">
                      {msg.text}
                    </p>
                  </div>
                ))}
              </div>
            )}

            {chatError && (
              <div className="flex items-start gap-2.5 p-3.5 rounded-lg bg-[#E5484D]/10 border border-[#E5484D]/30 text-sm text-[#F59B9E]">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{chatError}</span>
              </div>
            )}

            <form onSubmit={handleChatSubmit} className="flex flex-col sm:flex-row gap-3">
              <input
                type="text"
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                placeholder="Например: как лучше пикать мид на Mirage за CT без AWP?"
                className="flex-1 px-4 py-2.5 text-sm bg-[#14171C] border border-[#262C36] rounded-lg text-[#ECEFF4] placeholder:text-[#5F6876] focus:outline-none focus:border-[#E5A024]"
              />
              <button
                type="submit"
                disabled={isSendingChat || !question.trim()}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold text-[#0D0F12] bg-[#E5A024] hover:bg-[#F0B23E] disabled:bg-[#2A303B] disabled:text-[#6E7785] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-not-allowed"
              >
                {isSendingChat ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Send className="w-4 h-4" />
                )}
                Спросить
              </button>
            </form>
          </>
        )}
      </section>

      {/* Image Lightbox */}
      {lightboxImage && (
        <div
          className="fixed inset-0 z-50 bg-black/90 flex items-center justify-center p-4"
          onClick={() => setLightboxImage(null)}
        >
          <button
            type="button"
            onClick={() => setLightboxImage(null)}
            aria-label="Закрыть просмотр"
            className="absolute top-5 right-5 p-2 rounded-lg bg-[#1A1F28] text-[#ECEFF4] hover:bg-[#262D3A] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
          <img
            src={lightboxImage}
            alt="Увеличенный кадр разбора"
            className="max-w-full max-h-[90vh] rounded-lg border border-[#262C36]"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}
    </div>
  );
}
