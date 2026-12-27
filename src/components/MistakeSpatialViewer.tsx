import { useEffect, useMemo, useState } from 'react';
import { Box, Layers, Lock } from 'lucide-react';
import { TacticalMap2D } from './TacticalMap2D';
import { TacticalMap3D } from './TacticalMap3D';
import {
  getMapLayout,
  resolveMistakeMarkers,
  type MapMistakeMarker,
} from '../data/mapLayouts';
import {
  CATEGORY_LABELS,
  SEVERITY_LABELS,
  type CS2Map,
  type MistakeCategory,
  type MistakeSeverity,
} from '../types';

export interface SpatialMistakeInput {
  id: string;
  title: string;
  severity: MistakeSeverity;
  category: MistakeCategory;
  timestamp: string;
  whatHappened: string;
  howToFix: string;
  zoneName?: string;
  mapX?: number | null;
  mapY?: number | null;
  enemyX?: number | null;
  enemyY?: number | null;
  elevation?: number | null;
}

interface MistakeSpatialViewerProps {
  mapName: CS2Map | string;
  mistakes: SpatialMistakeInput[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  heading?: string;
  subheading?: string;
  allow3D?: boolean;
  onUpgradeNeeded?: (reason: string) => void;
}

const SEVERITY_TEXT: Record<MistakeSeverity, string> = {
  critical: 'text-[#F07175]',
  major: 'text-[#E5A024]',
  minor: 'text-[#7AB3E8]',
};

export function MistakeSpatialViewer({
  mapName,
  mistakes,
  selectedId,
  onSelect,
  heading = 'Карта ошибок — 2D и 3D',
  subheading = 'Переключайтесь между плоской тактической схемой и объёмной 3D-ареной. Нажмите на маркер, чтобы увидеть вектор угрозы и разбор угла.',
  allow3D = true,
  onUpgradeNeeded,
}: MistakeSpatialViewerProps) {
  const [mode, setMode] = useState<'2d' | '3d'>(allow3D ? '3d' : '2d');

  useEffect(() => {
    if (!allow3D && mode === '3d') {
      setMode('2d');
    }
  }, [allow3D, mode]);

  const layout = useMemo(() => getMapLayout(mapName), [mapName]);
  const markers: MapMistakeMarker[] = useMemo(
    () => resolveMistakeMarkers(mistakes, layout),
    [mistakes, layout]
  );

  const selectedMarker = useMemo(
    () => markers.find((m) => m.id === selectedId) ?? markers[0] ?? null,
    [markers, selectedId]
  );

  if (markers.length === 0) {
    return null;
  }

  return (
    <section className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <h2 className="text-xl font-semibold text-[#ECEFF4]">{heading}</h2>
          <p className="text-sm text-[#8B95A5] max-w-2xl">{subheading}</p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-[#14171C] border border-[#262C36] rounded-lg shrink-0 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setMode('2d')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              mode === '2d'
                ? 'bg-[#252B36] text-[#ECEFF4]'
                : 'text-[#8B95A5] hover:text-[#ECEFF4]'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            2D схема
          </button>
          <button
            type="button"
            onClick={() => {
              if (!allow3D) {
                onUpgradeNeeded?.('3D арена доступна на тарифах «Премиум» и «Премиум Pro».');
                return;
              }
              setMode('3d');
            }}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              mode === '3d'
                ? 'bg-[#E5A024] text-[#0D0F12]'
                : 'text-[#8B95A5] hover:text-[#ECEFF4]'
            }`}
          >
            {allow3D ? <Box className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
            3D арена
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-8">
          {mode === '2d' ? (
            <TacticalMap2D
              layout={layout}
              markers={markers}
              selectedId={selectedMarker?.id ?? null}
              onSelect={onSelect}
            />
          ) : (
            <TacticalMap3D
              layout={layout}
              markers={markers}
              selectedId={selectedMarker?.id ?? null}
              onSelect={onSelect}
            />
          )}
        </div>

        {/* Selected mistake inspector & quick list */}
        <div className="lg:col-span-4 flex flex-col rounded-xl border border-[#262C36] bg-[#14171C] overflow-hidden max-h-[520px]">
          {selectedMarker && (
            <div className="p-4 border-b border-[#222831] space-y-2.5 bg-[#171B22]">
              <div className="flex flex-wrap items-center gap-2 text-xs text-[#8B95A5]">
                <span className="font-mono tabular-nums text-[#E5A024]">
                  #{selectedMarker.index}
                </span>
                <span className={`font-medium ${SEVERITY_TEXT[selectedMarker.severity]}`}>
                  {SEVERITY_LABELS[selectedMarker.severity]}
                </span>
                <span aria-hidden="true">·</span>
                <span>{selectedMarker.zoneName}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">{selectedMarker.timestamp}</span>
              </div>
              <h3 className="text-sm font-semibold text-[#ECEFF4] leading-snug">
                {selectedMarker.title}
              </h3>
              <p className="text-xs text-[#9AA4B2] leading-relaxed line-clamp-3">
                {selectedMarker.summary}
              </p>
              <div className="pt-1">
                <p className="text-[11px] font-medium text-[#E5A024] mb-0.5">Как исправить</p>
                <p className="text-xs text-[#DCE1E9] leading-relaxed line-clamp-4">
                  {selectedMarker.howToFix}
                </p>
              </div>
            </div>
          )}

          <div className="flex-1 overflow-y-auto divide-y divide-[#1E232C]">
            {markers.map((m) => {
              const isActive = m.id === selectedMarker?.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => onSelect(m.id)}
                  className={`w-full text-left px-4 py-3 transition-colors cursor-pointer ${
                    isActive ? 'bg-[#1E242E]' : 'hover:bg-[#191D24]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-[11px] text-[#7D8796] mb-0.5">
                    <span>
                      <span className="font-mono tabular-nums text-[#9AA4B2] mr-1.5">
                        {String(m.index).padStart(2, '0')}.
                      </span>
                      <span className={SEVERITY_TEXT[m.severity]}>
                        {SEVERITY_LABELS[m.severity]}
                      </span>
                      <span className="mx-1.5" aria-hidden="true">·</span>
                      <span>{CATEGORY_LABELS[m.category]}</span>
                    </span>
                    <span className="font-mono tabular-nums shrink-0">{m.zoneName}</span>
                  </div>
                  <p className={`text-xs truncate ${isActive ? 'text-[#ECEFF4] font-medium' : 'text-[#C5CDD9]'}`}>
                    {m.title}
                  </p>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
