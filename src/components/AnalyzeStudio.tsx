import { useRef, useState, type DragEvent, type ChangeEvent } from 'react';
import {
  Camera,
  Film,
  ImagePlus,
  Loader2,
  Trash2,
  Upload,
  AlertCircle,
} from 'lucide-react';
import {
  CS2_MAPS,
  CS2_ROLES,
  PLANS,
  type AttachedFrame,
  type CS2Map,
  type CS2Role,
  type CS2Side,
  type MatchContext,
  type PlanId,
} from '../types';
import {
  captureVideoElementFrame,
  compressImageFile,
  extractVideoKeyframes,
  formatFileSize,
  formatTimestamp,
} from '../utils/media';

const HERO_IMG = '/src/assets/images/hero_cs2_studio_1798362782660.jpg';
const MAX_RAW_VIDEO_BYTES = 14 * 1024 * 1024; // Up to 14 MB sends raw video + frames

interface AnalyzeStudioProps {
  context: MatchContext;
  onChangeContext: (next: MatchContext) => void;
  frames: AttachedFrame[];
  onChangeFrames: (next: AttachedFrame[]) => void;
  videoFile: File | null;
  videoUrl: string | null;
  videoDuration: number;
  onSelectVideo: (file: File | null, url: string | null, duration: number) => void;
  isAnalyzing: boolean;
  errorMessage: string | null;
  currentPlan: PlanId;
  freeUsedCount: number;
  onSubmit: () => void;
  onOpenGuide: () => void;
  onOpenPricing: (reason: string) => void;
}

export function AnalyzeStudio({
  context,
  onChangeContext,
  frames,
  onChangeFrames,
  videoFile,
  videoUrl,
  videoDuration,
  onSelectVideo,
  isAnalyzing,
  errorMessage,
  currentPlan,
  freeUsedCount,
  onSubmit,
  onOpenGuide,
  onOpenPricing,
}: AnalyzeStudioProps) {
  const plan = PLANS[currentPlan];
  const maxFrames = plan.maxFrames;
  const maxFileBytes = plan.maxFileSizeBytes;
  const freeQuotaExceeded = plan.maxAnalyses !== null && freeUsedCount >= plan.maxAnalyses;
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const videoPreviewRef = useRef<HTMLVideoElement | null>(null);
  const uploadSectionRef = useRef<HTMLElement | null>(null);

  const [isDragging, setIsDragging] = useState(false);
  const [isProcessingMedia, setIsProcessingMedia] = useState(false);
  const [extractProgress, setExtractProgress] = useState<{
    current: number;
    total: number;
    ts: number;
  } | null>(null);
  const [rangeStart, setRangeStart] = useState<number | null>(null);
  const [rangeEnd, setRangeEnd] = useState<number | null>(null);
  const [mediaNotice, setMediaNotice] = useState<string | null>(null);
  const [mediaError, setMediaError] = useState<string | null>(null);

  const scrollToUpload = () => {
    uploadSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setMediaError(null);
    setMediaNotice(null);

    const files = Array.from(fileList);
    const demFile = files.find((f) => f.name.toLowerCase().endsWith('.dem'));
    const incomingVideo = files.find(
      (f) =>
        f.type.startsWith('video/') ||
        /\.(mp4|webm|mov|mkv|m4v|avi)$/i.test(f.name)
    );
    const incomingImages = files.filter((f) => f.type.startsWith('image/'));

    if (demFile && !incomingVideo && incomingImages.length === 0) {
      setMediaError(
        'Файлы демки CS2 (.dem) нельзя открыть как видео в браузере. Запишите нужный матч или хайлайт в MP4 / WebM / MOV / MKV (до 5 ГБ) и перетащите сюда.'
      );
      return;
    }

    if (!incomingVideo && incomingImages.length === 0) {
      setMediaError('Поддерживаются видеофайлы (MP4, WebM, MOV, MKV до 5 ГБ) и изображения (PNG, JPG, WebP).');
      return;
    }

    if (incomingVideo && incomingVideo.size > maxFileBytes) {
      setMediaError(
        `Файл ${formatFileSize(incomingVideo.size)} превышает лимит тарифа «${plan.name}» (${plan.maxFileSizeLabel}). Перейдите на Премиум для видео до 5 ГБ.`
      );
      return;
    }

    setIsProcessingMedia(true);
    setExtractProgress(null);
    try {
      let baseFrames = frames;
      if (incomingVideo) {
        if (videoUrl) {
          URL.revokeObjectURL(videoUrl);
        }
        const url = URL.createObjectURL(incomingVideo);
        const autoCount = Math.min(maxFrames, incomingVideo.size > MAX_RAW_VIDEO_BYTES ? 12 : 8);
        const { duration, frames: extracted } = await extractVideoKeyframes(url, {
          count: autoCount,
          onProgress: (current, total, ts) => {
            setExtractProgress({ current, total, ts });
          },
        });
        onSelectVideo(incomingVideo, url, duration);
        setRangeStart(null);
        setRangeEnd(null);

        const keptScreenshots = frames.filter((f) => f.source === 'screenshot');
        baseFrames = [...extracted, ...keptScreenshots].slice(0, maxFrames);
        onChangeFrames(baseFrames);

        if (incomingVideo.size <= MAX_RAW_VIDEO_BYTES) {
          setMediaNotice(
            `Видео загружено (${formatFileSize(incomingVideo.size)}, ${formatTimestamp(duration)}). На анализ отправится сам клип и ${extracted.length} ключевых кадров.`
          );
        } else {
          setMediaNotice(
            `Файл ${formatFileSize(incomingVideo.size)} (${formatTimestamp(duration)}) открыт локально без ожидания загрузки в сеть. Извлечено ${extracted.length} кадров — можно выбрать конкретный отрезок ниже или захватить точный момент смерти.`
          );
        }
      }

      if (incomingImages.length > 0) {
        const remainingSlots = Math.max(0, maxFrames - baseFrames.length);
        if (remainingSlots === 0 && !incomingVideo) {
          setMediaError(`На тарифе «${plan.name}» доступно до ${maxFrames} кадров на разбор.`);
          return;
        }
        if (remainingSlots > 0) {
          const toProcess = incomingImages.slice(0, remainingSlots);
          const processed = await Promise.all(toProcess.map((img) => compressImageFile(img)));
          onChangeFrames([...baseFrames, ...processed].slice(0, maxFrames));
          if (!incomingVideo) {
            setMediaNotice(`Добавлено скриншотов: ${processed.length}.`);
          }
        }
      }
    } catch (err) {
      setMediaError(err instanceof Error ? err.message : 'Ошибка обработки файла.');
    } finally {
      setIsProcessingMedia(false);
      setExtractProgress(null);
    }
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    void handleFiles(e.dataTransfer.files);
  };

  const handleFileInput = (e: ChangeEvent<HTMLInputElement>) => {
    void handleFiles(e.target.files);
    e.target.value = '';
  };

  const handleCaptureCurrentFrame = () => {
    const vid = videoPreviewRef.current;
    if (!vid) return;
    if (frames.length >= maxFrames) {
      setMediaError(`На тарифе «${plan.name}» максимум ${maxFrames} кадров на один разбор.`);
      return;
    }
    try {
      const captured = captureVideoElementFrame(vid, vid.currentTime);
      const next = [...frames, captured].sort(
        (a, b) => (a.timestampSeconds ?? 99999) - (b.timestampSeconds ?? 99999)
      );
      onChangeFrames(next);
      setMediaError(null);
      setMediaNotice(`Добавлен кадр на отметке ${formatTimestamp(vid.currentTime)}.`);
    } catch {
      setMediaError('Не удалось захватить текущий кадр. Попробуйте поставить видео на паузу и повторить.');
    }
  };

  const handleExtractRange = async () => {
    if (!videoUrl) return;
    const start = rangeStart ?? 0;
    const end = rangeEnd ?? videoDuration;
    if (end <= start + 1) {
      setMediaError('Конец отрезка должен быть позже начала хотя бы на 1 секунду.');
      return;
    }
    setMediaError(null);
    setIsProcessingMedia(true);
    setExtractProgress(null);
    try {
      const { frames: extracted } = await extractVideoKeyframes(videoUrl, {
        count: Math.min(maxFrames, 14),
        startTime: start,
        endTime: end,
        onProgress: (current, total, ts) => {
          setExtractProgress({ current, total, ts });
        },
      });
      const keptScreenshots = frames.filter((f) => f.source === 'screenshot');
      onChangeFrames([...extracted, ...keptScreenshots].slice(0, maxFrames));
      setMediaNotice(
        `Извлечено ${extracted.length} кадров из отрезка ${formatTimestamp(start)} — ${formatTimestamp(end)}.`
      );
    } catch (err) {
      setMediaError(err instanceof Error ? err.message : 'Не удалось извлечь кадры из выбранного отрезка.');
    } finally {
      setIsProcessingMedia(false);
      setExtractProgress(null);
    }
  };

  const handleRemoveFrame = (id: string) => {
    onChangeFrames(frames.filter((f) => f.id !== id));
  };

  const handleRemoveVideo = () => {
    if (videoUrl) {
      URL.revokeObjectURL(videoUrl);
    }
    onSelectVideo(null, null, 0);
    setRangeStart(null);
    setRangeEnd(null);
    onChangeFrames(frames.filter((f) => f.source === 'screenshot'));
    setMediaNotice(null);
  };

  const updateField = <K extends keyof MatchContext>(key: K, value: MatchContext[K]) => {
    onChangeContext({ ...context, [key]: value });
  };

  const updateStat = (key: keyof MatchContext['stats'], value: string) => {
    onChangeContext({
      ...context,
      stats: { ...context.stats, [key]: value },
    });
  };

  const canSubmit =
    !isAnalyzing &&
    !isProcessingMedia &&
    (Boolean(videoFile) || frames.length > 0 || context.description.trim().length >= 15);

  const insertPromptTemplate = () => {
    updateField(
      'description',
      'Раунд 18, счёт 9:8 за CT, 2 в 2 на Mirage. Я играл в коннекторе с M4A1-S и одной флешкой без смока. Тиммейт на А дал инфу о шагах в палсах и умер. Я сразу побежал на ретейк через джангл без чека ямы и получил в спину от люркера из паласа. Статистика за матч была неплохой, но часто умираю в таких разменах. Оцени мой геймсенс и скажи, какие ошибки я допускаю.'
    );
  };

  return (
    <div className="space-y-12">
      {/* Editorial Hero Split */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
        <div className="lg:col-span-6 flex flex-col justify-center space-y-5">
          <p className="text-xs font-medium tracking-wide text-[#E5A024]">
            Аналитика матчей Counter-Strike 2
          </p>
          <h1 className="text-3xl sm:text-4xl lg:text-[42px] font-semibold leading-[1.12] tracking-tight text-[#ECEFF4] [text-wrap:balance]">
            Разбор геймсенса и всех ошибок по вашей игре
          </h1>
          <p className="text-sm sm:text-base text-[#9AA4B2] leading-relaxed max-w-xl">
            Загрузите клип из матча, скриншоты ключевых моментов или опишите спорный раунд.
            Получите честную оценку шести навыков, список промахов с привязкой к таймкодам и план исправления на неделю.
          </p>
          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="button"
              onClick={scrollToUpload}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-[#0D0F12] bg-[#E5A024] hover:bg-[#F0B23E] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Upload className="w-4 h-4" />
              Загрузить момент
            </button>
            <button
              type="button"
              onClick={onOpenGuide}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-[#D4DAE3] bg-[#14171C] hover:bg-[#1C2129] border border-[#262C36] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Справочник ошибок
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#7D8796] pt-2">
            <span>Видео до 5 ГБ (MP4 / WebM / MOV / MKV)</span>
            <span aria-hidden="true">·</span>
            <span>Скриншоты HUD и радара</span>
            <span aria-hidden="true">·</span>
            <span>Текстовый разбор раунда</span>
          </div>
        </div>

        <div className="lg:col-span-6 relative rounded-xl overflow-hidden border border-[#262C36] bg-[#14171C] aspect-[16/10] lg:aspect-auto lg:min-h-[340px]">
          <img
            src={HERO_IMG}
            alt="Тёмная студия тактического разбора демки Counter-Strike 2"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#0D0F12]/80 via-[#0D0F12]/15 to-transparent" />
          <div className="absolute bottom-4 left-5 right-5 flex items-center justify-between gap-4 text-xs text-[#D4DAE3]">
            <span>Оценка позиционирования, таймингов и чтения карты</span>
            <span className="font-mono tabular-nums text-[#E5A024] shrink-0">6 метрик</span>
          </div>
        </div>
      </section>

      {/* Main Upload + Context Workspace */}
      <section ref={uploadSectionRef} className="pt-4 border-t border-[#222831] grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Left: Media Upload */}
        <div className="lg:col-span-7 space-y-6">
          <div className="space-y-1">
            <h2 className="text-xl font-semibold text-[#ECEFF4]">1. Загрузите видео или скриншоты</h2>
            <p className="text-sm text-[#8B95A5]">
              Чем лучше виден прицел, радар, патроны, гранаты и таймер, тем точнее будет оценка геймсенса.
            </p>
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept="video/*,.mkv,.mov,.avi,.m4v,image/*"
            multiple
            onChange={handleFileInput}
            className="hidden"
          />

          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
            onClick={() => fileInputRef.current?.click()}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                fileInputRef.current?.click();
              }
            }}
            className={`group rounded-xl border border-dashed transition-colors p-8 text-center cursor-pointer ${
              isDragging
                ? 'border-[#E5A024] bg-[#E5A024]/5'
                : 'border-[#323A47] bg-[#14171C] hover:border-[#4A5568] hover:bg-[#171B22]'
            }`}
          >
            {isProcessingMedia ? (
              <div className="flex flex-col items-center gap-3 py-4">
                <Loader2 className="w-7 h-7 text-[#E5A024] animate-spin" />
                <div className="space-y-1.5 w-full max-w-xs">
                  <p className="text-sm text-[#D4DAE3]">
                    {extractProgress
                      ? `Извлечение кадра ${extractProgress.current} из ${extractProgress.total} · ${formatTimestamp(extractProgress.ts)}`
                      : 'Открываем файл и готовим кадры...'}
                  </p>
                  {extractProgress && (
                    <div className="h-1.5 w-full rounded-full bg-[#222832] overflow-hidden">
                      <div
                        className="h-full bg-[#E5A024] transition-all duration-200"
                        style={{
                          width: `${Math.round((extractProgress.current / extractProgress.total) * 100)}%`,
                        }}
                      />
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div className="flex flex-col items-center gap-3 py-2">
                <div className="w-11 h-11 rounded-lg bg-[#1C212A] border border-[#2B323E] flex items-center justify-center text-[#E5A024]">
                  <ImagePlus className="w-5 h-5" />
                </div>
                <div className="space-y-1">
                  <p className="text-sm font-medium text-[#ECEFF4]">
                    Перетащите видео до 5 ГБ или скриншоты сюда
                  </p>
                  <p className="text-xs text-[#7D8796]">
                    Файлы до 14 МБ анализируются целиком + кадры. Крупные записи (до 5 ГБ) читаются прямо с диска по ключевым кадрам без загрузки в сеть.
                  </p>
                </div>
              </div>
            )}
          </div>

          {mediaError && (
            <div className="flex items-start gap-2.5 p-3.5 rounded-lg bg-[#E5484D]/10 border border-[#E5484D]/30 text-sm text-[#F59B9E]">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{mediaError}</span>
            </div>
          )}

          {mediaNotice && !mediaError && (
            <p className="text-xs text-[#9AA4B2]">{mediaNotice}</p>
          )}

          {/* Video Preview with Manual Frame Capture */}
          {videoUrl && videoFile && (
            <div className="rounded-xl border border-[#262C36] bg-[#14171C] overflow-hidden">
              <div className="px-4 py-3 border-b border-[#262C36] flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2 min-w-0 text-xs text-[#D4DAE3]">
                  <Film className="w-4 h-4 text-[#E5A024] shrink-0" />
                  <span className="truncate font-medium max-w-[200px] sm:max-w-[260px]">{videoFile.name}</span>
                  <span className="text-[#6E7785] shrink-0">·</span>
                  <span className="font-mono tabular-nums text-[#8B95A5] shrink-0">
                    {formatFileSize(videoFile.size)}
                  </span>
                  <span className="text-[#6E7785] shrink-0">·</span>
                  <span className="font-mono tabular-nums text-[#8B95A5] shrink-0">
                    {formatTimestamp(videoDuration)}
                  </span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={handleCaptureCurrentFrame}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#ECEFF4] bg-[#222832] hover:bg-[#2C3442] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Camera className="w-3.5 h-3.5 text-[#E5A024]" />
                    Захватить кадр
                  </button>
                  <button
                    type="button"
                    onClick={handleRemoveVideo}
                    aria-label="Удалить видео"
                    className="p-1.5 text-[#7D8796] hover:text-[#F07175] transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
              <video
                ref={videoPreviewRef}
                src={videoUrl}
                controls
                playsInline
                className="w-full max-h-[340px] bg-black"
              />
              <div className="px-4 py-3 border-t border-[#222831] flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2 text-xs text-[#9AA4B2]">
                  <span>Отрезок:</span>
                  <button
                    type="button"
                    onClick={() => {
                      const t = videoPreviewRef.current?.currentTime ?? 0;
                      setRangeStart(t);
                    }}
                    className="px-2.5 py-1 rounded bg-[#1C212A] hover:bg-[#262D3A] border border-[#2C3442] text-[#ECEFF4] font-mono tabular-nums whitespace-nowrap cursor-pointer"
                  >
                    Начало: {formatTimestamp(rangeStart ?? 0)}
                  </button>
                  <span aria-hidden="true">—</span>
                  <button
                    type="button"
                    onClick={() => {
                      const t = videoPreviewRef.current?.currentTime ?? videoDuration;
                      setRangeEnd(t);
                    }}
                    className="px-2.5 py-1 rounded bg-[#1C212A] hover:bg-[#262D3A] border border-[#2C3442] text-[#ECEFF4] font-mono tabular-nums whitespace-nowrap cursor-pointer"
                  >
                    Конец: {formatTimestamp(rangeEnd ?? videoDuration)}
                  </button>
                </div>
                <button
                  type="button"
                  disabled={isProcessingMedia}
                  onClick={() => void handleExtractRange()}
                  className="px-3 py-1.5 text-xs font-medium text-[#E5A024] hover:text-[#F0B23E] bg-[#1C212A] hover:bg-[#252C38] border border-[#2C3442] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                >
                  Собрать кадры из отрезка
                </button>
              </div>
              <p className="px-4 pb-3 text-xs text-[#7D8796]">
                Для длинных записей перемотайте на нужный раунд или клатч, отметьте «Начало» и «Конец» и нажмите «Собрать кадры из отрезка» — либо захватывайте отдельные секунды смерти.
              </p>
            </div>
          )}

          {/* Extracted Frames / Screenshots Grid */}
          {frames.length > 0 && (
            <div className="space-y-3">
              <div className="flex items-center justify-between text-xs text-[#8B95A5]">
                <span>Прикреплённые кадры для разбора</span>
                <span className="font-mono tabular-nums">{frames.length} / {maxFrames}</span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                {frames.map((frame) => (
                  <div
                    key={frame.id}
                    className="group relative rounded-lg overflow-hidden border border-[#262C36] bg-[#14171C] aspect-video"
                  >
                    <img
                      src={frame.dataUrl}
                      alt={frame.label}
                      className="w-full h-full object-cover"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent" />
                    <span className="absolute bottom-1.5 left-2 right-7 text-[11px] font-mono tabular-nums text-[#ECEFF4] truncate">
                      {frame.timestampSeconds !== null
                        ? formatTimestamp(frame.timestampSeconds)
                        : frame.label}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleRemoveFrame(frame.id)}
                      aria-label={`Удалить кадр ${frame.label}`}
                      className="absolute top-1.5 right-1.5 p-1 rounded bg-black/70 text-[#D4DAE3] hover:text-[#F07175] opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Right: Match Context Form */}
        <div className="lg:col-span-5 space-y-6">
          <div className="space-y-1">
            <h2 className="text-xl font-semibold text-[#ECEFF4]">2. Контекст матча</h2>
            <p className="text-sm text-[#8B95A5]">
              Необязательно, но помогает оценить решения под ваш ранг и роль.
            </p>
          </div>

          <div className="space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="match-title" className="block text-xs font-medium text-[#9AA4B2]">
                Название разбора
              </label>
              <input
                id="match-title"
                type="text"
                value={context.title}
                onChange={(e) => updateField('title', e.target.value)}
                placeholder="Например: Клатч 1в2 на Mirage или матч Faceit"
                className="w-full px-3.5 py-2.5 text-sm bg-[#14171C] border border-[#262C36] rounded-lg text-[#ECEFF4] placeholder:text-[#5F6876] focus:outline-none focus:border-[#E5A024] transition-colors"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label htmlFor="match-map" className="block text-xs font-medium text-[#9AA4B2]">
                  Карта
                </label>
                <select
                  id="match-map"
                  value={context.map}
                  onChange={(e) => updateField('map', e.target.value as CS2Map)}
                  className="w-full px-3 py-2.5 text-sm bg-[#14171C] border border-[#262C36] rounded-lg text-[#ECEFF4] focus:outline-none focus:border-[#E5A024] transition-colors"
                >
                  {CS2_MAPS.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="match-side" className="block text-xs font-medium text-[#9AA4B2]">
                  Сторона
                </label>
                <select
                  id="match-side"
                  value={context.side}
                  onChange={(e) => updateField('side', e.target.value as CS2Side)}
                  className="w-full px-3 py-2.5 text-sm bg-[#14171C] border border-[#262C36] rounded-lg text-[#ECEFF4] focus:outline-none focus:border-[#E5A024] transition-colors"
                >
                  <option value="CT">CT (Защита)</option>
                  <option value="T">T (Атака)</option>
                  <option value="Обе стороны">Обе стороны</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label htmlFor="match-role" className="block text-xs font-medium text-[#9AA4B2]">
                  Роль
                </label>
                <select
                  id="match-role"
                  value={context.role}
                  onChange={(e) => updateField('role', e.target.value as CS2Role)}
                  className="w-full px-3 py-2.5 text-sm bg-[#14171C] border border-[#262C36] rounded-lg text-[#ECEFF4] focus:outline-none focus:border-[#E5A024] transition-colors"
                >
                  {CS2_ROLES.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="match-rank" className="block text-xs font-medium text-[#9AA4B2]">
                  Ранг / ЭЛО
                </label>
                <input
                  id="match-rank"
                  type="text"
                  value={context.rank}
                  onChange={(e) => updateField('rank', e.target.value)}
                  placeholder="14 000 / Faceit 6"
                  className="w-full px-3.5 py-2.5 text-sm bg-[#14171C] border border-[#262C36] rounded-lg text-[#ECEFF4] placeholder:text-[#5F6876] focus:outline-none focus:border-[#E5A024] transition-colors"
                />
              </div>
            </div>

            <div className="grid grid-cols-5 gap-2">
              <div className="space-y-1">
                <label htmlFor="stat-k" className="block text-[11px] text-[#8B95A5]">
                  K
                </label>
                <input
                  id="stat-k"
                  type="text"
                  inputMode="numeric"
                  value={context.stats.kills ?? ''}
                  onChange={(e) => updateStat('kills', e.target.value)}
                  placeholder="18"
                  className="w-full px-2.5 py-2 text-sm font-mono tabular-nums bg-[#14171C] border border-[#262C36] rounded-lg text-[#ECEFF4] placeholder:text-[#535C69] focus:outline-none focus:border-[#E5A024]"
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="stat-d" className="block text-[11px] text-[#8B95A5]">
                  D
                </label>
                <input
                  id="stat-d"
                  type="text"
                  inputMode="numeric"
                  value={context.stats.deaths ?? ''}
                  onChange={(e) => updateStat('deaths', e.target.value)}
                  placeholder="16"
                  className="w-full px-2.5 py-2 text-sm font-mono tabular-nums bg-[#14171C] border border-[#262C36] rounded-lg text-[#ECEFF4] placeholder:text-[#535C69] focus:outline-none focus:border-[#E5A024]"
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="stat-a" className="block text-[11px] text-[#8B95A5]">
                  A
                </label>
                <input
                  id="stat-a"
                  type="text"
                  inputMode="numeric"
                  value={context.stats.assists ?? ''}
                  onChange={(e) => updateStat('assists', e.target.value)}
                  placeholder="5"
                  className="w-full px-2.5 py-2 text-sm font-mono tabular-nums bg-[#14171C] border border-[#262C36] rounded-lg text-[#ECEFF4] placeholder:text-[#535C69] focus:outline-none focus:border-[#E5A024]"
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="stat-adr" className="block text-[11px] text-[#8B95A5]">
                  ADR
                </label>
                <input
                  id="stat-adr"
                  type="text"
                  inputMode="numeric"
                  value={context.stats.adr ?? ''}
                  onChange={(e) => updateStat('adr', e.target.value)}
                  placeholder="79"
                  className="w-full px-2.5 py-2 text-sm font-mono tabular-nums bg-[#14171C] border border-[#262C36] rounded-lg text-[#ECEFF4] placeholder:text-[#535C69] focus:outline-none focus:border-[#E5A024]"
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="stat-hs" className="block text-[11px] text-[#8B95A5]">
                  HS%
                </label>
                <input
                  id="stat-hs"
                  type="text"
                  inputMode="numeric"
                  value={context.stats.hsPercent ?? ''}
                  onChange={(e) => updateStat('hsPercent', e.target.value)}
                  placeholder="48"
                  className="w-full px-2.5 py-2 text-sm font-mono tabular-nums bg-[#14171C] border border-[#262C36] rounded-lg text-[#ECEFF4] placeholder:text-[#535C69] focus:outline-none focus:border-[#E5A024]"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="match-desc" className="block text-xs font-medium text-[#9AA4B2]">
                  Описание раунда или вопросы тренеру
                </label>
                <button
                  type="button"
                  onClick={insertPromptTemplate}
                  className="text-xs text-[#E5A024] hover:text-[#F0B23E] whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Пример описания
                </button>
              </div>
              <textarea
                id="match-desc"
                rows={4}
                value={context.description}
                onChange={(e) => updateField('description', e.target.value)}
                placeholder="Что происходило в раунде, какая была инфа, сколько было денег/гранат и что вас смутило?"
                className="w-full px-3.5 py-2.5 text-sm bg-[#14171C] border border-[#262C36] rounded-lg text-[#ECEFF4] placeholder:text-[#5F6876] focus:outline-none focus:border-[#E5A024] transition-colors resize-y leading-relaxed"
              />
            </div>

            {errorMessage && (
              <div className="flex items-start gap-2.5 p-3.5 rounded-lg bg-[#E5484D]/10 border border-[#E5484D]/30 text-sm text-[#F59B9E]">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{errorMessage}</span>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#8B95A5] pt-1">
              <span>
                Тариф: <span className="text-[#ECEFF4] font-medium">{plan.name}</span>
                <span className="mx-1.5" aria-hidden="true">·</span>
                до {plan.maxFileSizeLabel} / {maxFrames} кадров
                {plan.maxAnalyses !== null && (
                  <>
                    <span className="mx-1.5" aria-hidden="true">·</span>
                    бесплатных: {Math.max(0, plan.maxAnalyses - freeUsedCount)} из {plan.maxAnalyses}
                  </>
                )}
              </span>
              {currentPlan !== 'pro' && (
                <button
                  type="button"
                  onClick={() => onOpenPricing('Перейдите на Премиум или Премиум Pro для безлимитных разборов.')}
                  className="text-[#E5A024] hover:text-[#F0B23E] cursor-pointer whitespace-nowrap"
                >
                  Улучшить тариф
                </button>
              )}
            </div>

            {freeQuotaExceeded ? (
              <button
                type="button"
                onClick={() =>
                  onOpenPricing(
                    'Бесплатный разбор уже использован. Подключите «Премиум» или «Премиум Pro», чтобы продолжить.'
                  )
                }
                className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-semibold text-[#0D0F12] bg-[#E5A024] hover:bg-[#F0B23E] rounded-lg transition-colors cursor-pointer"
              >
                Открыть безлимитные разборы (Премиум)
              </button>
            ) : (
              <button
                type="button"
                disabled={!canSubmit}
                onClick={onSubmit}
                className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-semibold text-[#0D0F12] bg-[#E5A024] hover:bg-[#F0B23E] disabled:bg-[#2A303B] disabled:text-[#6E7785] rounded-lg transition-colors cursor-pointer disabled:cursor-not-allowed"
              >
                {isAnalyzing ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Идёт разбор игры...
                  </>
                ) : (
                  'Оценить игру и найти ошибки'
                )}
              </button>
            )}

            <p className="text-xs text-[#6E7785] leading-relaxed">
              Если нет клипа под рукой, просто подробно опишите спорный раунд или вставьте текст статистики — разбор также сработает.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
