import { useMemo, useState } from 'react';
import { ArrowRight, Lock, Search, Trash2 } from 'lucide-react';
import { PLANS, type PlanId, type SavedAnalysis } from '../types';

interface HistoryViewProps {
  items: SavedAnalysis[];
  currentPlan: PlanId;
  onOpen: (item: SavedAnalysis) => void;
  onDelete: (id: string) => void;
  onStartAnalyze: () => void;
  onOpenPricing: (reason: string) => void;
}

export function HistoryView({
  items,
  currentPlan,
  onOpen,
  onDelete,
  onStartAnalyze,
  onOpenPricing,
}: HistoryViewProps) {
  const plan = PLANS[currentPlan];
  const [query, setQuery] = useState('');
  const [mapFilter, setMapFilter] = useState('all');
  const [compareIds, setCompareIds] = useState<string[]>([]);

  const maps = useMemo(() => {
    const set = new Set<string>();
    items.forEach((i) => set.add(i.context.map));
    return Array.from(set);
  }, [items]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((item) => {
      if (mapFilter !== 'all' && item.context.map !== mapFilter) return false;
      if (!q) return true;
      return (
        (item.context.title || '').toLowerCase().includes(q) ||
        item.context.map.toLowerCase().includes(q) ||
        item.result.summary.toLowerCase().includes(q)
      );
    });
  }, [items, query, mapFilter]);

  const avgScore = useMemo(() => {
    if (items.length === 0) return null;
    const sum = items.reduce((acc, item) => acc + item.result.overallScore, 0);
    return Math.round(sum / items.length);
  }, [items]);

  const compared = useMemo(() => {
    if (compareIds.length !== 2) return null;
    const a = items.find((i) => i.id === compareIds[0]);
    const b = items.find((i) => i.id === compareIds[1]);
    return a && b ? { older: b, newer: a } : null;
  }, [compareIds, items]);

  const toggleCompare = (id: string) => {
    if (!plan.allowCompareReports) {
      onOpenPricing('Сравнение двух разборов доступно на тарифе «Премиум Pro».');
      return;
    }
    setCompareIds((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= 2) return [prev[1], id];
      return [...prev, id];
    });
  };

  if (items.length === 0) {
    return (
      <div className="py-16 px-6 text-center rounded-xl border border-[#262C36] bg-[#14171C] space-y-4">
        <h1 className="text-2xl font-semibold text-[#ECEFF4]">История разборов пока пуста</h1>
        <p className="text-sm text-[#8B95A5] max-w-md mx-auto">
          Загрузите свой первый клип, скриншоты или описание раунда — каждый отчёт сохранится в браузере, чтобы вы могли отслеживать прогресс.
        </p>
        <div className="pt-2">
          <button
            type="button"
            onClick={onStartAnalyze}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-[#0D0F12] bg-[#E5A024] hover:bg-[#F0B23E] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Сделать первый разбор
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-[#222831]">
        <div className="space-y-1">
          <h1 className="text-3xl font-semibold tracking-tight text-[#ECEFF4]">История разборов</h1>
          <p className="text-sm text-[#8B95A5]">
            Всего сохранено: <span className="font-mono tabular-nums text-[#D4DAE3]">{items.length}</span>
            {avgScore !== null && (
              <>
                <span className="mx-2" aria-hidden="true">·</span>
                Средняя оценка:{' '}
                <span className="font-mono tabular-nums text-[#E5A024]">{avgScore} / 100</span>
              </>
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="relative">
            <Search className="w-4 h-4 text-[#6E7785] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Поиск по разборам..."
              className="pl-9 pr-3 py-2 text-sm bg-[#14171C] border border-[#262C36] rounded-lg text-[#ECEFF4] placeholder:text-[#6E7785] focus:outline-none focus:border-[#E5A024]"
            />
          </div>
          <select
            value={mapFilter}
            onChange={(e) => setMapFilter(e.target.value)}
            aria-label="Фильтр по карте"
            className="px-3 py-2 text-sm bg-[#14171C] border border-[#262C36] rounded-lg text-[#ECEFF4] focus:outline-none focus:border-[#E5A024]"
          >
            <option value="all">Все карты</option>
            {maps.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Pro Side-by-Side Comparison */}
      {compared && (
        <div className="rounded-xl border border-[#E5A024]/50 bg-[#14171C] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-xs font-medium text-[#E5A024]">Сравнение прогресса (Pro)</p>
              <h2 className="text-base font-semibold text-[#ECEFF4]">
                {compared.older.context.title || compared.older.context.map} vs{' '}
                {compared.newer.context.title || compared.newer.context.map}
              </h2>
            </div>
            <button
              type="button"
              onClick={() => setCompareIds([])}
              className="text-xs text-[#8B95A5] hover:text-[#ECEFF4] cursor-pointer"
            >
              Сбросить сравнение
            </button>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            {compared.newer.result.dimensions.map((dim) => {
              const oldDim = compared.older.result.dimensions.find((d) => d.key === dim.key);
              const delta = oldDim ? dim.score - oldDim.score : 0;
              return (
                <div
                  key={dim.key}
                  className="p-3 rounded-lg bg-[#191D25] border border-[#262C36] space-y-1"
                >
                  <p className="text-[11px] text-[#8B95A5] truncate">{dim.label}</p>
                  <p className="font-mono tabular-nums text-lg font-semibold text-[#ECEFF4]">
                    {dim.score}
                  </p>
                  <p
                    className={`font-mono tabular-nums text-xs ${
                      delta > 0 ? 'text-[#30A46C]' : delta < 0 ? 'text-[#F07175]' : 'text-[#8B95A5]'
                    }`}
                  >
                    {delta > 0 ? `+${delta}` : delta} к прошлому
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <div className="overflow-x-auto rounded-xl border border-[#262C36] bg-[#14171C]">
        <table className="w-full text-left border-collapse text-sm">
          <thead>
            <tr className="border-b border-[#262C36] text-xs text-[#8B95A5]">
              <th className="py-3 px-4 font-medium">Дата</th>
              <th className="py-3 px-4 font-medium">Разбор</th>
              <th className="py-3 px-4 font-medium">Карта</th>
              <th className="py-3 px-4 font-medium text-right">Ошибки</th>
              <th className="py-3 px-4 font-medium text-right">Оценка</th>
              <th className="py-3 px-4 font-medium text-right">Сравнить</th>
              <th className="py-3 px-4 font-medium text-right">Действия</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#222831]">
            {filtered.map((item) => {
              const isSelectedForCompare = compareIds.includes(item.id);
              return (
                <tr
                  key={item.id}
                  className="hover:bg-[#191D24] transition-colors cursor-pointer"
                  onClick={() => onOpen(item)}
                >
                  <td className="py-3.5 px-4 font-mono tabular-nums text-xs text-[#8B95A5] whitespace-nowrap">
                    {new Date(item.createdAt).toLocaleDateString('ru-RU', {
                      day: '2-digit',
                      month: '2-digit',
                      year: '2-digit',
                    })}
                  </td>
                  <td className="py-3.5 px-4">
                    <p className="font-medium text-[#ECEFF4] truncate max-w-[260px]">
                      {item.context.title || `Разбор игры — ${item.context.map}`}
                    </p>
                    <p className="text-xs text-[#7D8796] truncate max-w-[300px]">
                      {item.result.estimatedLevel}
                    </p>
                  </td>
                  <td className="py-3.5 px-4 text-[#B8C0CC] whitespace-nowrap">
                    {item.context.map} · {item.context.side}
                  </td>
                  <td className="py-3.5 px-4 font-mono tabular-nums text-right text-[#D4DAE3] whitespace-nowrap">
                    {item.result.mistakes.length}
                  </td>
                  <td className="py-3.5 px-4 font-mono tabular-nums text-right font-semibold text-[#E5A024] whitespace-nowrap">
                    {item.result.overallScore}
                  </td>
                  <td
                    className="py-3.5 px-4 text-right whitespace-nowrap"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <button
                      type="button"
                      onClick={() => toggleCompare(item.id)}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 text-[11px] rounded border transition-colors cursor-pointer ${
                        isSelectedForCompare
                          ? 'border-[#E5A024] bg-[#E5A024]/15 text-[#E5A024]'
                          : 'border-[#2C3442] text-[#9AA4B2] hover:text-[#ECEFF4]'
                      }`}
                    >
                      {!plan.allowCompareReports && <Lock className="w-3 h-3" />}
                      {isSelectedForCompare ? 'Выбран' : 'Выбрать'}
                    </button>
                  </td>
                  <td
                    className="py-3.5 px-4 text-right whitespace-nowrap"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <button
                      type="button"
                      onClick={() => onDelete(item.id)}
                      aria-label="Удалить разбор"
                      className="p-1.5 text-[#7D8796] hover:text-[#F07175] transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
