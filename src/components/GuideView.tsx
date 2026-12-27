import { useMemo, useState } from 'react';
import { ArrowRight, Search } from 'lucide-react';
import { MISTAKES_GUIDE } from '../data/mistakesGuide';
import { MistakeSpatialViewer } from './MistakeSpatialViewer';
import {
  CATEGORY_LABELS,
  SEVERITY_LABELS,
  type MistakeCategory,
  type MistakeSeverity,
} from '../types';

interface GuideViewProps {
  onStartAnalyze: () => void;
}

const MIRAGE_IMG = '/src/assets/images/map_mirage_tactical_1798362782321.jpg';
const DUST_IMG = '/src/assets/images/map_dust_tactical_1798362782764.jpg';

const SEVERITY_TEXT_COLOR: Record<MistakeSeverity, string> = {
  critical: 'text-[#F07175]',
  major: 'text-[#E5A024]',
  minor: 'text-[#7AB3E8]',
};

export function GuideView({ onStartAnalyze }: GuideViewProps) {
  const [categoryFilter, setCategoryFilter] = useState<'all' | MistakeCategory>('all');
  const [query, setQuery] = useState('');
  const [selectedGuideId, setSelectedGuideId] = useState<string | null>(
    MISTAKES_GUIDE[0]?.id ?? null
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return MISTAKES_GUIDE.filter((item) => {
      if (categoryFilter !== 'all' && item.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.symptom.toLowerCase().includes(q) ||
        item.fix.toLowerCase().includes(q)
      );
    });
  }, [categoryFilter, query]);

  const categories: Array<{ id: 'all' | MistakeCategory; label: string }> = [
    { id: 'all', label: 'Все' },
    { id: 'game_sense', label: 'Геймсенс' },
    { id: 'positioning', label: 'Позиция' },
    { id: 'aim_crosshair', label: 'Прицел и аим' },
    { id: 'timing', label: 'Тайминг' },
    { id: 'utility', label: 'Гранаты' },
    { id: 'economy_team', label: 'Команда и эко' },
  ];

  return (
    <div className="space-y-10">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
        <div className="lg:col-span-7 flex flex-col justify-center space-y-4">
          <p className="text-xs font-medium tracking-wide text-[#E5A024]">База знаний тренера</p>
          <h1 className="text-3xl sm:text-4xl font-semibold tracking-tight text-[#ECEFF4] [text-wrap:balance]">
            Типичные ошибки в CS2, которые тормозят рост ЭЛО
          </h1>
          <p className="text-sm sm:text-base text-[#9AA4B2] leading-relaxed max-w-2xl">
            Разберите ключевые промахи в геймсенсе, позиционировании и дисциплине пиков.
            Сравните их со своими матчами или загрузите свой клип для персонального вердикта.
          </p>
          <div className="pt-2">
            <button
              type="button"
              onClick={onStartAnalyze}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-[#0D0F12] bg-[#E5A024] hover:bg-[#F0B23E] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Разобрать свою игру
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="lg:col-span-5 grid grid-cols-2 gap-4">
          <div className="relative overflow-hidden rounded-xl border border-[#262C36] bg-[#14171C] aspect-[4/3] lg:aspect-auto lg:h-full">
            <img
              src={MIRAGE_IMG}
              alt="Тактическая схема закрытого двора для анализа углов"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover opacity-85"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#0D0F12]/90 via-[#0D0F12]/20 to-transparent" />
            <div className="absolute bottom-3 left-3.5 right-3.5 text-xs text-[#DCE1E9]">
              Контроль углов · Ретейки
            </div>
          </div>
          <div className="relative overflow-hidden rounded-xl border border-[#262C36] bg-[#14171C] aspect-[4/3] lg:aspect-auto lg:h-full">
            <img
              src={DUST_IMG}
              alt="Тактическая схема симметричной арены для анализа таймингов"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover opacity-85"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#0D0F12]/90 via-[#0D0F12]/20 to-transparent" />
            <div className="absolute bottom-3 left-3.5 right-3.5 text-xs text-[#DCE1E9]">
              Тайминги · Линии прострела
            </div>
          </div>
        </div>
      </div>

      {/* Interactive 2D / 3D Showcase on Mirage */}
      <MistakeSpatialViewer
        mapName="Mirage"
        mistakes={filtered.map((item) => ({
          id: item.id,
          title: item.title,
          severity: item.severity,
          category: item.category,
          timestamp: item.zoneName,
          whatHappened: item.symptom,
          howToFix: item.fix,
          zoneName: item.zoneName,
          mapX: item.mapX,
          mapY: item.mapY,
          enemyX: item.enemyX,
          enemyY: item.enemyY,
          elevation: item.elevation,
        }))}
        selectedId={selectedGuideId}
        onSelect={setSelectedGuideId}
        heading="Разбор позиций на карте — 2D и 3D"
        subheading="Посмотрите, где именно возникают типовые ошибки на Mirage и откуда наказывает соперник. Вращайте 3D-арену или переключитесь на 2D схему."
      />

      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-[#262C36]">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-[#14171C] border border-[#262C36] rounded-lg">
          {categories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setCategoryFilter(cat.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                categoryFilter === cat.id
                  ? 'bg-[#252B36] text-[#ECEFF4]'
                  : 'text-[#8B95A5] hover:text-[#ECEFF4]'
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>

        <div className="relative w-full md:w-64 shrink-0">
          <Search className="w-4 h-4 text-[#6E7785] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Поиск по ошибкам..."
            className="w-full pl-9 pr-3 py-2 text-sm bg-[#14171C] border border-[#262C36] rounded-lg text-[#ECEFF4] placeholder:text-[#6E7785] focus:outline-none focus:border-[#E5A024] transition-colors"
          />
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="py-12 text-center border border-[#262C36] rounded-xl bg-[#14171C]">
          <p className="text-sm text-[#9AA4B2]">По вашему запросу ничего не найдено.</p>
          <button
            type="button"
            onClick={() => {
              setQuery('');
              setCategoryFilter('all');
            }}
            className="mt-3 text-xs font-medium text-[#E5A024] hover:text-[#F0B23E] cursor-pointer"
          >
            Сбросить фильтры
          </button>
        </div>
      ) : (
        <div className="divide-y divide-[#222831] border-t border-b border-[#222831]">
          {filtered.map((item, idx) => (
            <article key={item.id} className="py-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-4 space-y-2">
                <div className="flex items-center gap-2 text-xs text-[#8B95A5]">
                  <span className="font-mono tabular-nums text-[#6E7785]">
                    {String(idx + 1).padStart(2, '0')}.
                  </span>
                  <span className={SEVERITY_TEXT_COLOR[item.severity]}>
                    {SEVERITY_LABELS[item.severity]}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{CATEGORY_LABELS[item.category]}</span>
                </div>
                <h2 className="text-lg font-semibold text-[#ECEFF4] leading-snug">{item.title}</h2>
                <p className="text-sm text-[#9AA4B2] leading-relaxed">{item.symptom}</p>
              </div>

              <div className="lg:col-span-8 grid grid-cols-1 sm:grid-cols-2 gap-6">
                <div className="space-y-1.5">
                  <h3 className="text-xs font-medium text-[#8B95A5]">Почему это наказывается</h3>
                  <p className="text-sm text-[#D4DAE3] leading-relaxed">{item.whyWrong}</p>
                </div>
                <div className="space-y-3">
                  <div className="space-y-1.5">
                    <h3 className="text-xs font-medium text-[#E5A024]">Как исправить</h3>
                    <p className="text-sm text-[#ECEFF4] leading-relaxed">{item.fix}</p>
                  </div>
                  <p className="text-xs text-[#9AA4B2] leading-relaxed">
                    <span className="text-[#C8D0DC] font-medium">Упражнение:</span> {item.drill}
                  </p>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
