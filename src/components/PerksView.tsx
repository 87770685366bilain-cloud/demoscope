import { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  Lock,
  Pause,
  Play,
  RotateCcw,
  SkipForward,
} from 'lucide-react';
import { PLANS, type PlanId } from '../types';

interface PerksViewProps {
  currentPlan: PlanId;
  onOpenPricing: (reason: string) => void;
}

type PerkTab = 'crosshair' | 'autoexec' | 'economy' | 'warmup';

interface CrosshairState {
  size: number;
  thickness: number;
  gap: number;
  outline: boolean;
  dot: boolean;
  color: string;
}

const CROSSHAIR_COLORS = [
  { id: 'green', label: 'Зелёный', hex: '#00FF66', r: 0, g: 255, b: 102 },
  { id: 'cyan', label: 'Бирюзовый', hex: '#00E5FF', r: 0, g: 229, b: 255 },
  { id: 'yellow', label: 'Жёлтый', hex: '#FFE600', r: 255, g: 230, b: 0 },
  { id: 'white', label: 'Белый', hex: '#FFFFFF', r: 255, g: 255, b: 255 },
  { id: 'amber', label: 'Янтарный', hex: '#E5A024', r: 229, g: 160, b: 36 },
];

const CROSSHAIR_PRESETS: Array<{ name: string; cfg: CrosshairState }> = [
  {
    name: 'Классика Pro',
    cfg: { size: 2.5, thickness: 1, gap: -2.5, outline: false, dot: false, color: 'green' },
  },
  {
    name: 'Точка для тапов',
    cfg: { size: 1.5, thickness: 1, gap: -4, outline: true, dot: true, color: 'cyan' },
  },
  {
    name: 'Широкий спрей',
    cfg: { size: 3.5, thickness: 1, gap: -1, outline: true, dot: false, color: 'yellow' },
  },
  {
    name: 'Минимал AWP/Rifle',
    cfg: { size: 2, thickness: 0.5, gap: -3, outline: false, dot: false, color: 'white' },
  },
];

const LOSS_BONUS_TABLE = [1400, 1900, 2400, 2900, 3400];

const WARMUP_ROUTINES = [
  {
    id: '10',
    label: '10 мин · Быстрая',
    phases: [
      { title: 'Aim Botz — плавные тапы в голову', seconds: 180 },
      { title: 'DM — только AK-47, без зажима', seconds: 240 },
      { title: 'Повтор 3 ключевых смоков и флешек', seconds: 180 },
    ],
  },
  {
    id: '20',
    label: '20 мин · Стандарт',
    phases: [
      { title: 'Aim Botz — 150 киллов контр-стрейфами', seconds: 300 },
      { title: 'DM — пистолеты (USP / Glock)', seconds: 240 },
      { title: 'DM — M4A1-S и AK-47 бёрстами по 2–3 пули', seconds: 420 },
      { title: 'Префайр на любимой карте', seconds: 240 },
    ],
  },
  {
    id: '30',
    label: '30 мин · Турнирная',
    phases: [
      { title: 'Aim Botz — 250 киллов и флики 90°', seconds: 420 },
      { title: 'Recoil Master — спрей AK-47 и M4 первые 12 пуль', seconds: 300 },
      { title: 'DM — винтовки (приоритет уровень головы)', seconds: 600 },
      { title: 'Повторение гранат и ретейк-углов', seconds: 480 },
    ],
  },
];

function formatTimer(sec: number): string {
  const s = Math.max(0, sec);
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

export function PerksView({ currentPlan, onOpenPricing }: PerksViewProps) {
  const plan = PLANS[currentPlan];
  const [tab, setTab] = useState<PerkTab>('crosshair');

  // Crosshair state
  const [ch, setCh] = useState<CrosshairState>(CROSSHAIR_PRESETS[0].cfg);
  const [chBg, setChBg] = useState<'dark' | 'dust'>('dark');
  const [copiedCh, setCopiedCh] = useState(false);

  // autoexec state
  const [radarScale, setRadarScale] = useState(0.38);
  const [radarCentered, setRadarCentered] = useState(false);
  const [radarRotate, setRadarRotate] = useState(true);
  const [fpsMax, setFpsMax] = useState(400);
  const [cqNetGraph, setCqNetGraph] = useState(true);
  const [quietMenuMusic, setQuietMenuMusic] = useState(true);
  const [quickSwitchQ, setQuickSwitchQ] = useState(true);
  const [copiedCfg, setCopiedCfg] = useState(false);

  // Economy calculator state
  const [ecoSide, setEcoSide] = useState<'CT' | 'T'>('CT');
  const [lossStreak, setLossStreak] = useState(1);
  const [myMoney, setMyMoney] = useState(2400);
  const [teamAvgMoney, setTeamAvgMoney] = useState(2150);

  // Warmup timer state
  const [routineId, setRoutineId] = useState('10');
  const [phaseIdx, setPhaseIdx] = useState(0);
  const [secondsLeft, setSecondsLeft] = useState(WARMUP_ROUTINES[0].phases[0].seconds);
  const [timerRunning, setTimerRunning] = useState(false);

  const activeRoutine = useMemo(
    () => WARMUP_ROUTINES.find((r) => r.id === routineId) ?? WARMUP_ROUTINES[0],
    [routineId]
  );

  useEffect(() => {
    if (!timerRunning) return;
    const id = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev > 1) return prev - 1;
        if (phaseIdx + 1 < activeRoutine.phases.length) {
          setPhaseIdx((p) => p + 1);
          return activeRoutine.phases[phaseIdx + 1].seconds;
        }
        setTimerRunning(false);
        return 0;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [timerRunning, phaseIdx, activeRoutine]);

  const activeColor =
    CROSSHAIR_COLORS.find((c) => c.id === ch.color) ?? CROSSHAIR_COLORS[0];

  const crosshairCommand = useMemo(() => {
    const parts = [
      `cl_crosshairstyle 4`,
      `cl_crosshairsize ${ch.size}`,
      `cl_crosshairthickness ${ch.thickness}`,
      `cl_crosshairgap ${ch.gap}`,
      `cl_crosshairdot ${ch.dot ? 1 : 0}`,
      `cl_crosshair_drawoutline ${ch.outline ? 1 : 0}`,
      `cl_crosshaircolor 5`,
      `cl_crosshaircolor_r ${activeColor.r}`,
      `cl_crosshaircolor_g ${activeColor.g}`,
      `cl_crosshaircolor_b ${activeColor.b}`,
      `cl_crosshairusealpha 1`,
      `cl_crosshairalpha 255`,
    ];
    return parts.join('; ');
  }, [ch, activeColor]);

  const autoexecText = useMemo(() => {
    const lines = [
      '// Конфиг DemoScope для Counter-Strike 2',
      crosshairCommand,
      '',
      '// Радар для полного обзора карты',
      `cl_radar_scale ${radarScale.toFixed(2)}`,
      `cl_radar_always_centered ${radarCentered ? 1 : 0}`,
      `cl_radar_rotate ${radarRotate ? 1 : 0}`,
      'cl_radar_icon_scale_min 0.7',
      'cl_hud_radar_scale 1.15',
      '',
      '// Производительность и интерфейс',
      `fps_max ${fpsMax}`,
      `cl_hud_telemetry_frametime_show ${cqNetGraph ? 2 : 0}`,
      `cl_hud_telemetry_ping_show ${cqNetGraph ? 2 : 0}`,
      ...(quietMenuMusic
        ? ['snd_menumusic_volume 0', 'snd_roundstart_volume 0', 'snd_tensecondwarning_volume 0.15']
        : []),
      ...(quickSwitchQ
        ? [
            '',
            '// Удобные бинды',
            'bind "q" "lastinv"',
            'bind "mwheeldown" "+jump"',
          ]
        : []),
      '',
      'echo "DemoScope config loaded"',
    ];
    return lines.join('\n');
  }, [
    crosshairCommand,
    radarScale,
    radarCentered,
    radarRotate,
    fpsMax,
    cqNetGraph,
    quietMenuMusic,
    quickSwitchQ,
  ]);

  const ecoResult = useMemo(() => {
    const fullBuyMin = ecoSide === 'CT' ? 4100 : 3700;
    const forceMax = ecoSide === 'CT' ? 3500 : 3200;
    const nextLossBonus = LOSS_BONUS_TABLE[Math.min(4, lossStreak)];
    const projectedNextRound = teamAvgMoney + nextLossBonus;
    const minToSave = Math.max(0, fullBuyMin - nextLossBonus);

    let call = 'Эко / Сейв';
    let tone = 'text-[#7AB3E8]';
    let advice = `Оставьте минимум $${minToSave} на руках — тогда на следующем раунде у команды гарантированно будет $${fullBuyMin}+ на полный закуп.`;

    if (teamAvgMoney >= fullBuyMin && myMoney >= fullBuyMin - 400) {
      call = 'Полный бай';
      tone = 'text-[#30A46C]';
      advice = 'У всей команды хватает на винтовки, броню и гранаты. Синхронизируйте дроп тиммейту, если у него не хватает $300–500.';
    } else if (teamAvgMoney >= forceMax - 300 || projectedNextRound >= fullBuyMin + 1200) {
      call = 'Половинный / Форс-бай';
      tone = 'text-[#E5A024]';
      advice = `Можно рискнуть на форс (пистолеты + броня или дешёвые девайсы), оставив около $${minToSave} до гарантийного бая в следующем раунде.`;
    } else if (myMoney >= fullBuyMin && teamAvgMoney < forceMax - 500) {
      call = 'Эко с командой';
      tone = 'text-[#F07175]';
      advice = 'Не делайте соло-форс! Ваши деньги выше средних — купите максимум до лимита или скиньте на следующем раунде, чтобы не сломать экономику.';
    }

    return { fullBuyMin, nextLossBonus, projectedNextRound, minToSave, call, tone, advice };
  }, [ecoSide, lossStreak, myMoney, teamAvgMoney]);

  const copyText = async (text: string, which: 'ch' | 'cfg') => {
    try {
      await navigator.clipboard.writeText(text);
      if (which === 'ch') {
        setCopiedCh(true);
        window.setTimeout(() => setCopiedCh(false), 1800);
      } else {
        setCopiedCfg(true);
        window.setTimeout(() => setCopiedCfg(false), 1800);
      }
    } catch {
      // ignore clipboard errors
    }
  };

  const downloadCfg = () => {
    const blob = new Blob([autoexecText], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'autoexec.cfg';
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const tabs: Array<{ id: PerkTab; label: string; minPlan: 'premium' | 'pro' }> = [
    { id: 'crosshair', label: 'Прицел CS2', minPlan: 'premium' },
    { id: 'autoexec', label: 'autoexec и радар', minPlan: 'premium' },
    { id: 'economy', label: 'Экономика раунда', minPlan: 'pro' },
    { id: 'warmup', label: 'Таймер разминки', minPlan: 'pro' },
  ];

  const isLocked = (tabId: PerkTab) => {
    if (tabId === 'crosshair' || tabId === 'autoexec') return !plan.allowCrosshairAndCfg;
    return !plan.allowProTools;
  };

  const selectRoutine = (id: string) => {
    const found = WARMUP_ROUTINES.find((r) => r.id === id) ?? WARMUP_ROUTINES[0];
    setRoutineId(id);
    setPhaseIdx(0);
    setSecondsLeft(found.phases[0].seconds);
    setTimerRunning(false);
  };

  const locked = isLocked(tab);
  const reqPlanName = tab === 'economy' || tab === 'warmup' ? 'Премиум Pro' : 'Премиум';

  return (
    <div className="space-y-8">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-6 border-b border-[#222831]">
        <div className="space-y-1">
          <p className="text-xs font-medium text-[#E5A024]">Бонусные инструменты</p>
          <h1 className="text-3xl font-semibold tracking-tight text-[#ECEFF4]">
            Примочки для Премиум и Pro
          </h1>
          <p className="text-sm text-[#8B95A5]">
            Настройте прицел, скачайте готовый конфиг радара, рассчитайте экономику команды и разомнитесь по таймеру перед каткой.
          </p>
        </div>
        <div className="text-xs text-[#9AA4B2] shrink-0">
          Ваш тариф: <span className="font-semibold text-[#ECEFF4]">{plan.name}</span>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap items-center gap-1 p-1 bg-[#14171C] border border-[#262C36] rounded-lg w-fit">
        {tabs.map((t) => {
          const tLocked = isLocked(t.id);
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                tab === t.id
                  ? 'bg-[#252B36] text-[#ECEFF4]'
                  : 'text-[#8B95A5] hover:text-[#ECEFF4]'
              }`}
            >
              {tLocked && <Lock className="w-3 h-3 text-[#6E7785]" />}
              {t.label}
            </button>
          );
        })}
      </div>

      {/* Locked State */}
      {locked ? (
        <div className="py-14 px-6 rounded-xl border border-[#262C36] bg-[#14171C] text-center space-y-4">
          <div className="w-11 h-11 rounded-lg bg-[#1C212A] border border-[#2B323E] flex items-center justify-center mx-auto text-[#E5A024]">
            <Lock className="w-5 h-5" />
          </div>
          <h2 className="text-xl font-semibold text-[#ECEFF4]">
            Инструмент доступен на тарифе «{reqPlanName}»
          </h2>
          <p className="text-sm text-[#8B95A5] max-w-md mx-auto">
            Активируйте «{reqPlanName}», чтобы пользоваться этим инструментом без ограничений и забрать все бонусы DemoScope.
          </p>
          <button
            type="button"
            onClick={() => onOpenPricing(`Откройте инструмент в тарифе «${reqPlanName}»`)}
            className="px-5 py-2.5 text-sm font-semibold text-[#0D0F12] bg-[#E5A024] hover:bg-[#F0B23E] rounded-lg transition-colors cursor-pointer"
          >
            Открыть тарифы
          </button>
        </div>
      ) : (
        <>
          {/* Tab 1: Crosshair Builder */}
          {tab === 'crosshair' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
              <div className="lg:col-span-6 space-y-4">
                <div
                  className={`relative rounded-xl border border-[#262C36] h-72 flex items-center justify-center overflow-hidden ${
                    chBg === 'dark' ? 'bg-[#12161C]' : 'bg-[#C4B49A]'
                  }`}
                >
                  {/* Live crosshair SVG */}
                  <svg viewBox="-60 -60 120 120" className="w-40 h-40">
                    {(() => {
                      const gapPx = (ch.gap + 4) * 2.2;
                      const lenPx = ch.size * 5.2;
                      const thickPx = Math.max(1.2, ch.thickness * 2.2);
                      const col = activeColor.hex;
                      const strokeOut = '#000000';
                      const lines = [
                        { x: -gapPx - lenPx, y: -thickPx / 2, w: lenPx, h: thickPx },
                        { x: gapPx, y: -thickPx / 2, w: lenPx, h: thickPx },
                        { x: -thickPx / 2, y: -gapPx - lenPx, w: thickPx, h: lenPx },
                        { x: -thickPx / 2, y: gapPx, w: thickPx, h: lenPx },
                      ];
                      return (
                        <g>
                          {lines.map((l, idx) => (
                            <rect
                              key={idx}
                              x={l.x}
                              y={l.y}
                              width={l.w}
                              height={l.h}
                              fill={col}
                              stroke={ch.outline ? strokeOut : 'none'}
                              strokeWidth={ch.outline ? 1.4 : 0}
                            />
                          ))}
                          {ch.dot && (
                            <rect
                              x={-thickPx / 2}
                              y={-thickPx / 2}
                              width={thickPx}
                              height={thickPx}
                              fill={col}
                              stroke={ch.outline ? strokeOut : 'none'}
                              strokeWidth={ch.outline ? 1.2 : 0}
                            />
                          )}
                        </g>
                      );
                    })()}
                  </svg>

                  <div className="absolute bottom-3 right-3 flex items-center gap-1 p-1 rounded-md bg-black/55">
                    <button
                      type="button"
                      onClick={() => setChBg('dark')}
                      className={`px-2.5 py-1 text-[11px] rounded cursor-pointer ${
                        chBg === 'dark' ? 'bg-white/20 text-white' : 'text-white/70'
                      }`}
                    >
                      Тёмный фон
                    </button>
                    <button
                      type="button"
                      onClick={() => setChBg('dust')}
                      className={`px-2.5 py-1 text-[11px] rounded cursor-pointer ${
                        chBg === 'dust' ? 'bg-white/20 text-white' : 'text-white/70'
                      }`}
                    >
                      Светлый фон
                    </button>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2">
                  {CROSSHAIR_PRESETS.map((p) => (
                    <button
                      key={p.name}
                      type="button"
                      onClick={() => setCh(p.cfg)}
                      className="px-3 py-1.5 text-xs bg-[#14171C] hover:bg-[#1E232C] border border-[#262C36] rounded-lg text-[#D4DAE3] cursor-pointer"
                    >
                      {p.name}
                    </button>
                  ))}
                </div>
              </div>

              <div className="lg:col-span-6 space-y-5">
                <div className="space-y-4">
                  <label className="block space-y-1.5">
                    <div className="flex justify-between text-xs text-[#9AA4B2]">
                      <span>Длина (size)</span>
                      <span className="font-mono tabular-nums text-[#ECEFF4]">{ch.size}</span>
                    </div>
                    <input
                      type="range"
                      min={0.5}
                      max={6}
                      step={0.5}
                      value={ch.size}
                      onChange={(e) => setCh({ ...ch, size: Number(e.target.value) })}
                      className="w-full accent-[#E5A024]"
                    />
                  </label>

                  <label className="block space-y-1.5">
                    <div className="flex justify-between text-xs text-[#9AA4B2]">
                      <span>Толщина (thickness)</span>
                      <span className="font-mono tabular-nums text-[#ECEFF4]">{ch.thickness}</span>
                    </div>
                    <input
                      type="range"
                      min={0.5}
                      max={3}
                      step={0.5}
                      value={ch.thickness}
                      onChange={(e) => setCh({ ...ch, thickness: Number(e.target.value) })}
                      className="w-full accent-[#E5A024]"
                    />
                  </label>

                  <label className="block space-y-1.5">
                    <div className="flex justify-between text-xs text-[#9AA4B2]">
                      <span>Зазор (gap)</span>
                      <span className="font-mono tabular-nums text-[#ECEFF4]">{ch.gap}</span>
                    </div>
                    <input
                      type="range"
                      min={-5}
                      max={3}
                      step={0.5}
                      value={ch.gap}
                      onChange={(e) => setCh({ ...ch, gap: Number(e.target.value) })}
                      className="w-full accent-[#E5A024]"
                    />
                  </label>

                  <div className="flex flex-wrap items-center gap-4 pt-1 text-xs text-[#D4DAE3]">
                    <label className="inline-flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={ch.outline}
                        onChange={(e) => setCh({ ...ch, outline: e.target.checked })}
                        className="accent-[#E5A024]"
                      />
                      Чёрная обводка
                    </label>
                    <label className="inline-flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={ch.dot}
                        onChange={(e) => setCh({ ...ch, dot: e.target.checked })}
                        className="accent-[#E5A024]"
                      />
                      Точка в центре
                    </label>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    {CROSSHAIR_COLORS.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => setCh({ ...ch, color: c.id })}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs rounded-md border cursor-pointer ${
                          ch.color === c.id
                            ? 'border-[#E5A024] bg-[#1E232C] text-[#ECEFF4]'
                            : 'border-[#262C36] bg-[#14171C] text-[#9AA4B2]'
                        }`}
                      >
                        <span
                          className="w-2.5 h-2.5 rounded-full"
                          style={{ backgroundColor: c.hex }}
                        />
                        {c.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-2 pt-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs text-[#8B95A5]">Консольная команда для CS2</span>
                    <button
                      type="button"
                      onClick={() => void copyText(crosshairCommand, 'ch')}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#0D0F12] bg-[#E5A024] hover:bg-[#F0B23E] rounded-md cursor-pointer"
                    >
                      {copiedCh ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                      {copiedCh ? 'Скопировано' : 'Скопировать'}
                    </button>
                  </div>
                  <pre className="p-3 rounded-lg bg-[#101318] border border-[#262C36] text-xs font-mono text-[#B8C0CC] overflow-x-auto whitespace-pre-wrap break-all">
                    {crosshairCommand}
                  </pre>
                </div>
              </div>
            </div>
          )}

          {/* Tab 2: autoexec.cfg & Radar Generator */}
          {tab === 'autoexec' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
              <div className="lg:col-span-5 space-y-5">
                <label className="block space-y-1.5">
                  <div className="flex justify-between text-xs text-[#9AA4B2]">
                    <span>Масштаб радара (cl_radar_scale)</span>
                    <span className="font-mono tabular-nums text-[#ECEFF4]">
                      {radarScale.toFixed(2)}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0.28}
                    max={0.7}
                    step={0.02}
                    value={radarScale}
                    onChange={(e) => setRadarScale(Number(e.target.value))}
                    className="w-full accent-[#E5A024]"
                  />
                </label>

                <label className="block space-y-1.5">
                  <div className="flex justify-between text-xs text-[#9AA4B2]">
                    <span>Лимит FPS (fps_max)</span>
                    <span className="font-mono tabular-nums text-[#ECEFF4]">{fpsMax}</span>
                  </div>
                  <input
                    type="range"
                    min={144}
                    max={600}
                    step={16}
                    value={fpsMax}
                    onChange={(e) => setFpsMax(Number(e.target.value))}
                    className="w-full accent-[#E5A024]"
                  />
                </label>

                <div className="space-y-3 text-sm text-[#D4DAE3]">
                  <label className="flex items-center gap-2.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={!radarCentered}
                      onChange={(e) => setRadarCentered(!e.target.checked)}
                      className="accent-[#E5A024]"
                    />
                    Показывать всю карту на радаре (без центрирования)
                  </label>
                  <label className="flex items-center gap-2.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={radarRotate}
                      onChange={(e) => setRadarRotate(e.target.checked)}
                      className="accent-[#E5A024]"
                    />
                    Вращать радар по взгляду игрока
                  </label>
                  <label className="flex items-center gap-2.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={cqNetGraph}
                      onChange={(e) => setCqNetGraph(e.target.checked)}
                      className="accent-[#E5A024]"
                    />
                    Компактные FPS и пинг в углу (только при просадках)
                  </label>
                  <label className="flex items-center gap-2.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={quietMenuMusic}
                      onChange={(e) => setQuietMenuMusic(e.target.checked)}
                      className="accent-[#E5A024]"
                    />
                    Убрать громкую музыку меню и оставить тихий таймер бомбы
                  </label>
                  <label className="flex items-center gap-2.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={quickSwitchQ}
                      onChange={(e) => setQuickSwitchQ(e.target.checked)}
                      className="accent-[#E5A024]"
                    />
                    Добавить прыжок на колёсико мыши вниз
                  </label>
                </div>
              </div>

              <div className="lg:col-span-7 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <span className="text-xs text-[#8B95A5]">
                    Положите файл в папку <span className="font-mono">game/csgo/cfg/</span>
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void copyText(autoexecText, 'cfg')}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#D4DAE3] bg-[#14171C] hover:bg-[#1E232C] border border-[#262C36] rounded-md cursor-pointer"
                    >
                      {copiedCfg ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                      {copiedCfg ? 'Скопировано' : 'Копировать'}
                    </button>
                    <button
                      type="button"
                      onClick={downloadCfg}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-[#0D0F12] bg-[#E5A024] hover:bg-[#F0B23E] rounded-md cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Скачать autoexec.cfg
                    </button>
                  </div>
                </div>
                <pre className="p-4 rounded-xl bg-[#101318] border border-[#262C36] text-xs font-mono text-[#C8D0DC] overflow-x-auto leading-relaxed max-h-[380px]">
                  {autoexecText}
                </pre>
              </div>
            </div>
          )}

          {/* Tab 3: CS2 Economy Calculator (Pro) */}
          {tab === 'economy' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
              <div className="lg:col-span-6 space-y-5">
                <div className="flex items-center gap-1 p-1 bg-[#14171C] border border-[#262C36] rounded-lg w-fit">
                  {(['CT', 'T'] as const).map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setEcoSide(s)}
                      className={`px-4 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                        ecoSide === s ? 'bg-[#252B36] text-[#ECEFF4]' : 'text-[#8B95A5]'
                      }`}
                    >
                      {s === 'CT' ? 'Защита (CT)' : 'Атака (T)'}
                    </button>
                  ))}
                </div>

                <label className="block space-y-1.5">
                  <div className="flex justify-between text-xs text-[#9AA4B2]">
                    <span>Серия поражений (loss-bonus)</span>
                    <span className="font-mono tabular-nums text-[#E5A024]">
                      {lossStreak} → ${LOSS_BONUS_TABLE[Math.min(4, lossStreak)]}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={4}
                    step={1}
                    value={lossStreak}
                    onChange={(e) => setLossStreak(Number(e.target.value))}
                    className="w-full accent-[#E5A024]"
                  />
                </label>

                <label className="block space-y-1.5">
                  <div className="flex justify-between text-xs text-[#9AA4B2]">
                    <span>Ваши деньги сейчас</span>
                    <span className="font-mono tabular-nums text-[#ECEFF4]">${myMoney}</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={10000}
                    step={100}
                    value={myMoney}
                    onChange={(e) => setMyMoney(Number(e.target.value))}
                    className="w-full accent-[#E5A024]"
                  />
                </label>

                <label className="block space-y-1.5">
                  <div className="flex justify-between text-xs text-[#9AA4B2]">
                    <span>Средние деньги команды</span>
                    <span className="font-mono tabular-nums text-[#ECEFF4]">${teamAvgMoney}</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={10000}
                    step={100}
                    value={teamAvgMoney}
                    onChange={(e) => setTeamAvgMoney(Number(e.target.value))}
                    className="w-full accent-[#E5A024]"
                  />
                </label>
              </div>

              <div className="lg:col-span-6 p-6 rounded-xl bg-[#14171C] border border-[#262C36] space-y-5 self-start">
                <div className="space-y-1">
                  <p className="text-xs text-[#8B95A5]">Рекомендуемое решение на раунд</p>
                  <p className={`text-2xl font-semibold ${ecoResult.tone}`}>{ecoResult.call}</p>
                </div>
                <p className="text-sm text-[#D4DAE3] leading-relaxed">{ecoResult.advice}</p>
                <div className="grid grid-cols-3 gap-3 pt-4 border-t border-[#222831]">
                  <div>
                    <p className="text-[11px] text-[#7D8796]">Бонус поражения</p>
                    <p className="text-base font-mono tabular-nums font-semibold text-[#ECEFF4]">
                      ${ecoResult.nextLossBonus}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-[#7D8796]">Оставить минимум</p>
                    <p className="text-base font-mono tabular-nums font-semibold text-[#E5A024]">
                      ${ecoResult.minToSave}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-[#7D8796]">Бюджет след. раунда</p>
                    <p className="text-base font-mono tabular-nums font-semibold text-[#30A46C]">
                      ${ecoResult.projectedNextRound}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Tab 4: Warmup Timer (Pro) */}
          {tab === 'warmup' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
              <div className="lg:col-span-5 p-6 rounded-xl bg-[#14171C] border border-[#262C36] space-y-6 text-center">
                <div className="flex flex-wrap justify-center gap-2">
                  {WARMUP_ROUTINES.map((r) => (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => selectRoutine(r.id)}
                      className={`px-3 py-1.5 text-xs rounded-md border cursor-pointer ${
                        routineId === r.id
                          ? 'bg-[#252B36] border-[#E5A024]/60 text-[#ECEFF4]'
                          : 'bg-[#101318] border-[#262C36] text-[#8B95A5]'
                      }`}
                    >
                      {r.label}
                    </button>
                  ))}
                </div>

                <div className="space-y-1.5 py-2">
                  <p className="text-xs text-[#E5A024]">
                    Этап {phaseIdx + 1} из {activeRoutine.phases.length}
                  </p>
                  <p className="text-5xl font-mono tabular-nums font-semibold text-[#ECEFF4]">
                    {formatTimer(secondsLeft)}
                  </p>
                  <p className="text-sm text-[#D4DAE3] pt-1">
                    {activeRoutine.phases[phaseIdx]?.title}
                  </p>
                </div>

                <div className="flex items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => setTimerRunning((v) => !v)}
                    className="inline-flex items-center gap-1.5 px-5 py-2.5 text-sm font-semibold text-[#0D0F12] bg-[#E5A024] hover:bg-[#F0B23E] rounded-lg cursor-pointer"
                  >
                    {timerRunning ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                    {timerRunning ? 'Пауза' : 'Старт'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const next = (phaseIdx + 1) % activeRoutine.phases.length;
                      setPhaseIdx(next);
                      setSecondsLeft(activeRoutine.phases[next].seconds);
                      setTimerRunning(false);
                    }}
                    aria-label="Следующий этап"
                    className="p-2.5 rounded-lg bg-[#1C212A] hover:bg-[#252B36] border border-[#262C36] text-[#D4DAE3] cursor-pointer"
                  >
                    <SkipForward className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPhaseIdx(0);
                      setSecondsLeft(activeRoutine.phases[0].seconds);
                      setTimerRunning(false);
                    }}
                    aria-label="Сбросить таймер"
                    className="p-2.5 rounded-lg bg-[#1C212A] hover:bg-[#252B36] border border-[#262C36] text-[#D4DAE3] cursor-pointer"
                  >
                    <RotateCcw className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="lg:col-span-7 divide-y divide-[#222831] border-t border-b border-[#222831]">
                {activeRoutine.phases.map((p, idx) => (
                  <button
                    key={p.title}
                    type="button"
                    onClick={() => {
                      setPhaseIdx(idx);
                      setSecondsLeft(p.seconds);
                      setTimerRunning(false);
                    }}
                    className={`w-full text-left py-4 px-3 flex items-center justify-between gap-4 transition-colors cursor-pointer ${
                      idx === phaseIdx ? 'bg-[#171B22]' : 'hover:bg-[#14171C]'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <span className="font-mono tabular-nums text-xs text-[#E5A024]">
                        {String(idx + 1).padStart(2, '0')}.
                      </span>
                      <span className={`text-sm ${idx === phaseIdx ? 'text-[#ECEFF4] font-medium' : 'text-[#9AA4B2]'}`}>
                        {p.title}
                      </span>
                    </div>
                    <span className="font-mono tabular-nums text-xs text-[#8B95A5] shrink-0">
                      {formatTimer(p.seconds)}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
