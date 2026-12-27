import { useEffect, useState } from 'react';
import { Crown, Menu, X } from 'lucide-react';
import { AnalyzeStudio } from './components/AnalyzeStudio';
import { ReportView } from './components/ReportView';
import { HistoryView } from './components/HistoryView';
import { GuideView } from './components/GuideView';
import { PerksView } from './components/PerksView';
import { PricingView } from './components/PricingView';
import {
  PLANS,
  type AppView,
  type AttachedFrame,
  type BillingCycle,
  type CS2AnalysisResult,
  type MatchContext,
  type PlanId,
  type SavedAnalysis,
} from './types';
import { fileToDataUrl, stripDataUrlPrefix } from './utils/media';
import { downloadDemoScopeApp } from './utils/export';

const STORAGE_KEY = 'demoscope_cs2_history_v1';
const PLAN_STORAGE_KEY = 'demoscope_plan_v1';
const BILLING_STORAGE_KEY = 'demoscope_billing_v1';
const FREE_USED_STORAGE_KEY = 'demoscope_free_used_v1';
const MAX_RAW_VIDEO_BYTES = 14 * 1024 * 1024;

const DEFAULT_CONTEXT: MatchContext = {
  title: '',
  map: 'Mirage',
  side: 'CT',
  role: 'Рифлер / Энтри',
  rank: '',
  scoreline: '',
  description: '',
  stats: {
    kills: '',
    deaths: '',
    assists: '',
    adr: '',
    hsPercent: '',
  },
};

function loadHistory(): SavedAnalysis[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveHistory(items: SavedAnalysis[]): void {
  try {
    // Store at most 15 items and keep thumbnails compact
    const trimmed = items.slice(0, 15).map((item) => ({
      ...item,
      thumbnails: item.thumbnails.slice(0, 4),
    }));
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(trimmed));
  } catch {
    // Quota fallback: save without thumbnails
    try {
      const stripped = items.slice(0, 15).map((item) => ({
        ...item,
        thumbnails: [],
      }));
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(stripped));
    } catch {
      // Ignore storage failure
    }
  }
}

function loadPlan(): PlanId {
  try {
    const raw = window.localStorage.getItem(PLAN_STORAGE_KEY);
    if (raw === 'free' || raw === 'premium' || raw === 'pro') return raw;
    return 'free';
  } catch {
    return 'free';
  }
}

function loadBillingCycle(): BillingCycle {
  try {
    const raw = window.localStorage.getItem(BILLING_STORAGE_KEY);
    return raw === 'annual' ? 'annual' : 'monthly';
  } catch {
    return 'monthly';
  }
}

function loadFreeUsedCount(): number {
  try {
    const raw = window.localStorage.getItem(FREE_USED_STORAGE_KEY);
    const parsed = raw ? Number.parseInt(raw, 10) : 0;
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
  } catch {
    return 0;
  }
}

export default function App() {
  const [view, setView] = useState<AppView>('analyze');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [history, setHistory] = useState<SavedAnalysis[]>(() => loadHistory());
  const [activeReport, setActiveReport] = useState<SavedAnalysis | null>(null);

  const [plan, setPlan] = useState<PlanId>(() => loadPlan());
  const [billingCycle, setBillingCycle] = useState<BillingCycle>(() => loadBillingCycle());
  const [freeUsedCount, setFreeUsedCount] = useState<number>(() => loadFreeUsedCount());
  const [upgradeReason, setUpgradeReason] = useState<string | null>(null);

  const [context, setContext] = useState<MatchContext>(DEFAULT_CONTEXT);
  const [frames, setFrames] = useState<AttachedFrame[]>([]);
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [videoDuration, setVideoDuration] = useState(0);
  const [reportVideoUrl, setReportVideoUrl] = useState<string | null>(null);

  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isDownloadingApp, setIsDownloadingApp] = useState(false);

  const openPricing = (reason?: string) => {
    setUpgradeReason(reason ?? null);
    setView('pricing');
    setMobileMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleDownloadApp = async () => {
    if (!PLANS[plan].allowAppDownload) {
      openPricing('Скачивание локальной версии DemoScope (ZIP) входит в тариф «Премиум Pro».');
      return;
    }
    setErrorMessage(null);
    setIsDownloadingApp(true);
    try {
      await downloadDemoScopeApp();
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Не удалось скачать DemoScope.');
    } finally {
      setIsDownloadingApp(false);
    }
  };

  useEffect(() => {
    const origin = window.location.origin;
    const pageUrl = origin + window.location.pathname;
    const imageUrl = `${origin}/src/assets/images/hero_cs2_studio_1798362782660.jpg`;

    const setMeta = (attr: 'property' | 'name', key: string, value: string) => {
      let el = document.querySelector(`meta[${attr}="${key}"]`);
      if (!el) {
        el = document.createElement('meta');
        el.setAttribute(attr, key);
        document.head.appendChild(el);
      }
      el.setAttribute('content', value);
    };

    setMeta('property', 'og:url', pageUrl);
    setMeta('property', 'og:image', imageUrl);
    setMeta('name', 'twitter:image', imageUrl);

    let canonical = document.querySelector('link[rel="canonical"]');
    if (!canonical) {
      canonical = document.createElement('link');
      canonical.setAttribute('rel', 'canonical');
      document.head.appendChild(canonical);
    }
    canonical.setAttribute('href', pageUrl);
  }, []);

  useEffect(() => {
    saveHistory(history);
  }, [history]);

  useEffect(() => {
    try {
      window.localStorage.setItem(PLAN_STORAGE_KEY, plan);
    } catch {
      // Ignore storage failure
    }
  }, [plan]);

  useEffect(() => {
    try {
      window.localStorage.setItem(BILLING_STORAGE_KEY, billingCycle);
    } catch {
      // Ignore storage failure
    }
  }, [billingCycle]);

  useEffect(() => {
    try {
      window.localStorage.setItem(FREE_USED_STORAGE_KEY, String(freeUsedCount));
    } catch {
      // Ignore storage failure
    }
  }, [freeUsedCount]);

  useEffect(() => {
    return () => {
      if (videoUrl) URL.revokeObjectURL(videoUrl);
    };
  }, [videoUrl]);

  const navigate = (nextView: AppView) => {
    if (nextView !== 'pricing') {
      setUpgradeReason(null);
    }
    setView(nextView);
    setMobileMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleStartNew = () => {
    setErrorMessage(null);
    navigate('analyze');
  };

  const handleAnalyzeSubmit = async () => {
    const activeTier = PLANS[plan];
    if (activeTier.maxAnalyses !== null && freeUsedCount >= activeTier.maxAnalyses) {
      openPricing(
        'Бесплатный пробный разбор на тарифе «Базовый» уже использован. Выберите «Премиум» или «Премиум Pro», чтобы продолжить без ограничений.'
      );
      return;
    }

    setErrorMessage(null);
    setIsAnalyzing(true);

    try {
      let videoPayload: { mimeType: string; base64: string; fileName: string } | null = null;
      if (videoFile && videoFile.size <= MAX_RAW_VIDEO_BYTES) {
        const dataUrl = await fileToDataUrl(videoFile);
        videoPayload = {
          mimeType: videoFile.type || 'video/mp4',
          base64: stripDataUrlPrefix(dataUrl),
          fileName: videoFile.name,
        };
      }

      const framesPayload = frames.slice(0, activeTier.maxFrames).map((f) => ({
        label: f.label,
        timestampSeconds: f.timestampSeconds,
        mimeType: f.mimeType,
        base64: f.base64,
      }));

      const resp = await fetch('/api/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          context,
          frames: framesPayload,
          video: videoPayload,
          tier: plan,
        }),
      });

      const data = await resp.json();
      if (!resp.ok) {
        throw new Error(data.error || 'Не удалось выполнить разбор. Попробуйте ещё раз.');
      }

      const result = data.result as CS2AnalysisResult;
      const saved: SavedAnalysis = {
        id: crypto.randomUUID(),
        createdAt: new Date().toISOString(),
        context: {
          ...context,
          stats: { ...context.stats },
        },
        mediaKind: videoFile ? 'video' : frames.length > 0 ? 'frames' : 'text',
        mediaCount: frames.length,
        thumbnails: frames.slice(0, 6).map((f) => f.dataUrl),
        result,
      };

      if (plan === 'free') {
        setFreeUsedCount((prev) => prev + 1);
      }

      setActiveReport(saved);
      setReportVideoUrl(videoUrl);
      setHistory((prev) => [saved, ...prev]);
      navigate('report');
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Произошла ошибка при анализе. Попробуйте снова.'
      );
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleOpenHistoryItem = (item: SavedAnalysis) => {
    setActiveReport(item);
    setReportVideoUrl(null);
    navigate('report');
  };

  const handleDeleteHistoryItem = (id: string) => {
    setHistory((prev) => prev.filter((item) => item.id !== id));
    if (activeReport?.id === id) {
      setActiveReport(null);
      if (view === 'report') {
        setView('history');
      }
    }
  };

  const navItems: Array<{ id: AppView; label: string; disabled?: boolean }> = [
    { id: 'analyze', label: 'Разбор' },
    { id: 'report', label: 'Отчёт', disabled: !activeReport },
    { id: 'history', label: 'История' },
    { id: 'perks', label: 'Примочки' },
    { id: 'guide', label: 'Справочник' },
  ];

  const pricingButtonLabel =
    plan === 'pro' ? 'Премиум Pro' : plan === 'premium' ? 'Премиум' : 'Тарифы';

  return (
    <div className="min-h-screen flex flex-col bg-[#0D0F12] text-[#ECEFF4]">
      {/* Top Bar Contract: exactly 3 zones separated by gap-8 */}
      <header className="sticky top-0 z-40 border-b border-[#222831] bg-[#0D0F12]/95 backdrop-blur-sm">
        <div className="max-w-[1200px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single text element wordmark */}
          <button
            type="button"
            onClick={() => navigate('analyze')}
            className="font-display text-lg font-bold tracking-tight text-[#ECEFF4] hover:text-[#E5A024] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            DemoScope
          </button>

          {/* Zone 2: Clean single-line text nav links */}
          <nav className="hidden md:flex items-center gap-7 text-sm font-medium" aria-label="Основная навигация">
            {navItems.map((item) => {
              const isActive = view === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  disabled={item.disabled}
                  onClick={() => navigate(item.id)}
                  className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                    isActive
                      ? 'border-[#E5A024] text-[#ECEFF4]'
                      : item.disabled
                      ? 'border-transparent text-[#4B5360] cursor-not-allowed'
                      : 'border-transparent text-[#8B95A5] hover:text-[#ECEFF4] cursor-pointer'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: 1 primary action */}
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => openPricing()}
              className="hidden sm:inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#0D0F12] bg-[#E5A024] hover:bg-[#F0B23E] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Crown className="w-3.5 h-3.5" />
              {pricingButtonLabel}
            </button>
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label="Открыть меню"
              className="md:hidden p-2 text-[#D4DAE3] hover:text-[#ECEFF4] cursor-pointer"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Nav Drawer */}
        {mobileMenuOpen && (
          <nav className="md:hidden border-t border-[#222831] bg-[#111419] px-4 py-3 flex flex-col gap-1">
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                disabled={item.disabled}
                onClick={() => navigate(item.id)}
                className={`text-left px-3 py-2.5 text-sm rounded-lg transition-colors ${
                  view === item.id
                    ? 'bg-[#1D222B] text-[#E5A024] font-medium'
                    : item.disabled
                    ? 'text-[#4B5360]'
                    : 'text-[#D4DAE3] hover:bg-[#191D24]'
                }`}
              >
                {item.label}
              </button>
            ))}
            <button
              type="button"
              onClick={() => openPricing()}
              className="mt-1 inline-flex items-center justify-center gap-2 px-3 py-2.5 text-sm font-semibold text-[#0D0F12] bg-[#E5A024] rounded-lg"
            >
              <Crown className="w-4 h-4" />
              {pricingButtonLabel}
            </button>
          </nav>
        )}
      </header>

      {/* Main Content */}
      <main className="flex-1 w-full max-w-[1200px] mx-auto px-4 sm:px-6 py-8 sm:py-12">
        {view === 'analyze' && (
          <AnalyzeStudio
            context={context}
            onChangeContext={setContext}
            frames={frames}
            onChangeFrames={setFrames}
            videoFile={videoFile}
            videoUrl={videoUrl}
            videoDuration={videoDuration}
            onSelectVideo={(file, url, duration) => {
              setVideoFile(file);
              setVideoUrl(url);
              setVideoDuration(duration);
            }}
            isAnalyzing={isAnalyzing}
            errorMessage={errorMessage}
            currentPlan={plan}
            freeUsedCount={freeUsedCount}
            onSubmit={() => void handleAnalyzeSubmit()}
            onOpenGuide={() => navigate('guide')}
            onOpenPricing={openPricing}
          />
        )}

        {view === 'report' && activeReport && (
          <ReportView
            analysis={activeReport}
            activeVideoUrl={reportVideoUrl}
            currentPlan={plan}
            onNewAnalysis={handleStartNew}
            onOpenPricing={openPricing}
          />
        )}

        {view === 'report' && !activeReport && (
          <div className="py-16 text-center rounded-xl border border-[#262C36] bg-[#14171C] space-y-4">
            <h1 className="text-2xl font-semibold text-[#ECEFF4]">Сначала запустите разбор</h1>
            <p className="text-sm text-[#8B95A5]">
              Загрузите видео, скриншоты или описание раунда во вкладке «Разбор».
            </p>
            <button
              type="button"
              onClick={handleStartNew}
              className="px-5 py-2.5 text-sm font-semibold text-[#0D0F12] bg-[#E5A024] hover:bg-[#F0B23E] rounded-lg transition-colors cursor-pointer"
            >
              Перейти к загрузке
            </button>
          </div>
        )}

        {view === 'history' && (
          <HistoryView
            items={history}
            currentPlan={plan}
            onOpen={handleOpenHistoryItem}
            onDelete={handleDeleteHistoryItem}
            onStartAnalyze={handleStartNew}
            onOpenPricing={openPricing}
          />
        )}

        {view === 'perks' && (
          <PerksView currentPlan={plan} onOpenPricing={openPricing} />
        )}

        {view === 'pricing' && (
          <PricingView
            currentPlan={plan}
            billingCycle={billingCycle}
            freeUsedCount={freeUsedCount}
            upgradeReason={upgradeReason}
            onChangeBillingCycle={setBillingCycle}
            onActivatePlan={(nextPlan) => {
              setPlan(nextPlan);
              setUpgradeReason(null);
            }}
          />
        )}

        {view === 'guide' && <GuideView onStartAnalyze={handleStartNew} />}
      </main>

      {/* Quiet Footer */}
      <footer className="border-t border-[#1D222B] py-6">
        <div className="max-w-[1200px] mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-[#6E7785]">
          <span>DemoScope — разбор геймплея Counter-Strike 2</span>
          <button
            type="button"
            disabled={isDownloadingApp}
            onClick={() => void handleDownloadApp()}
            className="text-[#9AA4B2] hover:text-[#E5A024] transition-colors cursor-pointer whitespace-nowrap disabled:opacity-60"
          >
            {PLANS[plan].allowAppDownload
              ? isDownloadingApp
                ? 'Сборка архива...'
                : 'Скачать локальную версию (ZIP)'
              : 'Скачать локальную версию (Pro)'}
          </button>
        </div>
      </footer>
    </div>
  );
}
