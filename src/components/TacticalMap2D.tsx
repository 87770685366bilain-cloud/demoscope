import { useState } from 'react';
import type { MapMistakeMarker, TacticalMapLayout } from '../data/mapLayouts';
import type { MistakeSeverity } from '../types';

interface TacticalMap2DProps {
  layout: TacticalMapLayout;
  markers: MapMistakeMarker[];
  selectedId: string | null;
  onSelect: (id: string) => void;
}

const SEVERITY_COLORS: Record<MistakeSeverity, { fill: string; stroke: string; glow: string }> = {
  critical: { fill: '#E5484D', stroke: '#FFA1A4', glow: 'rgba(229, 72, 77, 0.35)' },
  major: { fill: '#E5A024', stroke: '#FCE09B', glow: 'rgba(229, 160, 36, 0.35)' },
  minor: { fill: '#5B9BD5', stroke: '#B9DCFC', glow: 'rgba(91, 155, 213, 0.35)' },
};

export function TacticalMap2D({ layout, markers, selectedId, onSelect }: TacticalMap2DProps) {
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const activeId = hoveredId ?? selectedId;

  return (
    <div className="relative w-full h-[460px] sm:h-[520px] rounded-xl border border-[#262C36] bg-[#0F1217] overflow-hidden select-none flex items-center justify-center p-2 sm:p-4">
      <svg
        viewBox="0 0 100 100"
        className="w-full h-full max-w-[540px] max-h-[540px]"
        role="img"
        aria-label={`2D тактическая схема ошибок на карте ${layout.name}`}
      >
        <defs>
          <pattern id="tactical-grid-2d" width="5" height="5" patternUnits="userSpaceOnUse">
            <path d="M 5 0 L 0 0 0 5" fill="none" stroke="#1A2029" strokeWidth="0.18" />
          </pattern>
          <pattern id="tactical-grid-major" width="20" height="20" patternUnits="userSpaceOnUse">
            <path d="M 20 0 L 0 0 0 20" fill="none" stroke="#232A36" strokeWidth="0.3" />
          </pattern>
          <marker
            id="arrow-critical"
            viewBox="0 0 10 10"
            refX="7"
            refY="5"
            markerWidth="4.5"
            markerHeight="4.5"
            orient="auto-start-reverse"
          >
            <path d="M 0 1.5 L 10 5 L 0 8.5 z" fill="#E5484D" />
          </marker>
          <marker
            id="arrow-major"
            viewBox="0 0 10 10"
            refX="7"
            refY="5"
            markerWidth="4.5"
            markerHeight="4.5"
            orient="auto-start-reverse"
          >
            <path d="M 0 1.5 L 10 5 L 0 8.5 z" fill="#E5A024" />
          </marker>
          <marker
            id="arrow-minor"
            viewBox="0 0 10 10"
            refX="7"
            refY="5"
            markerWidth="4.5"
            markerHeight="4.5"
            orient="auto-start-reverse"
          >
            <path d="M 0 1.5 L 10 5 L 0 8.5 z" fill="#5B9BD5" />
          </marker>
        </defs>

        {/* Background Grid */}
        <rect x="0" y="0" width="100" height="100" fill="#101318" />
        <rect x="0" y="0" width="100" height="100" fill="url(#tactical-grid-2d)" />
        <rect x="0" y="0" width="100" height="100" fill="url(#tactical-grid-major)" />

        {/* Sites & Spawns */}
        {layout.sites.map((site) => {
          const isBomb = site.kind === 'bomb';
          const isCt = site.kind === 'spawn_ct';
          return (
            <g key={site.label}>
              <rect
                x={site.x - site.w / 2}
                y={site.y - site.h / 2}
                width={site.w}
                height={site.h}
                rx="1.2"
                fill={
                  isBomb
                    ? 'rgba(229, 160, 36, 0.08)'
                    : isCt
                    ? 'rgba(91, 155, 213, 0.07)'
                    : 'rgba(196, 138, 72, 0.07)'
                }
                stroke={isBomb ? '#E5A024' : isCt ? '#5B9BD5' : '#A67C46'}
                strokeWidth="0.35"
                strokeDasharray={isBomb ? '1.6 1' : 'none'}
              />
              <text
                x={site.x}
                y={site.y + 0.8}
                textAnchor="middle"
                fill={isBomb ? '#E5A024' : isCt ? '#7AB3E8' : '#C99E67'}
                fontSize="2.3"
                fontWeight="600"
                opacity="0.78"
              >
                {site.label}
              </text>
            </g>
          );
        })}

        {/* Walls, Platforms, Cover Boxes */}
        {layout.walls.map((wall, idx) => {
          const isBox = wall.kind === 'box';
          const isPlatform = wall.kind === 'platform';
          return (
            <rect
              key={idx}
              x={wall.x - wall.w / 2}
              y={wall.y - wall.h / 2}
              width={wall.w}
              height={wall.h}
              rx={isBox ? '0.4' : '0.2'}
              fill={isPlatform ? '#1C222D' : isBox ? '#2B3340' : '#202630'}
              stroke={isBox ? '#455063' : '#323B49'}
              strokeWidth={isBox ? '0.3' : '0.25'}
            />
          );
        })}

        {/* Subtle Callout Labels */}
        {layout.callouts
          .filter((c) => !c.label.startsWith('Плент') && !c.label.includes('Спавн'))
          .map((c) => (
            <text
              key={c.label}
              x={c.x}
              y={c.y}
              textAnchor="middle"
              fill="#6E7785"
              fontSize="2.1"
              fontWeight="500"
              className="pointer-events-none"
            >
              {c.label}
            </text>
          ))}

        {/* Enemy Sightline Danger Vectors */}
        {markers.map((m) => {
          if (m.enemyX === null || m.enemyY === null) return null;
          const isSelected = m.id === activeId;
          const colors = SEVERITY_COLORS[m.severity];
          const opacity = selectedId ? (isSelected ? 0.95 : 0.16) : isSelected ? 0.95 : 0.42;

          return (
            <g key={`vec-${m.id}`} opacity={opacity} className="transition-opacity duration-200">
              <line
                x1={m.enemyX}
                y1={m.enemyY}
                x2={m.x}
                y2={m.y}
                stroke={colors.fill}
                strokeWidth={isSelected ? '0.65' : '0.4'}
                strokeDasharray="1.4 0.9"
                markerEnd={`url(#arrow-${m.severity})`}
              />
              {/* Enemy marker */}
              <polygon
                points={`${m.enemyX},${m.enemyY - 1.3} ${m.enemyX + 1.2},${m.enemyY + 0.9} ${m.enemyX - 1.2},${m.enemyY + 0.9}`}
                fill="#14171C"
                stroke={colors.fill}
                strokeWidth="0.45"
              />
            </g>
          );
        })}

        {/* Mistake Pins */}
        {markers.map((m) => {
          const isSelected = m.id === selectedId;
          const isHovered = m.id === hoveredId;
          const colors = SEVERITY_COLORS[m.severity];
          const r = isSelected ? 3.2 : isHovered ? 2.9 : 2.4;

          return (
            <g
              key={m.id}
              onClick={() => onSelect(m.id)}
              onMouseEnter={() => setHoveredId(m.id)}
              onMouseLeave={() => setHoveredId(null)}
              className="cursor-pointer"
              role="button"
              tabIndex={0}
              aria-label={`Ошибка ${m.index}: ${m.title}`}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onSelect(m.id);
                }
              }}
            >
              {(isSelected || isHovered) && (
                <circle cx={m.x} cy={m.y} r={r + 1.7} fill={colors.glow} />
              )}
              <circle
                cx={m.x}
                cy={m.y}
                r={r}
                fill={colors.fill}
                stroke={isSelected ? '#FFFFFF' : colors.stroke}
                strokeWidth={isSelected ? '0.65' : '0.35'}
              />
              <text
                x={m.x}
                y={m.y + 0.85}
                textAnchor="middle"
                fill="#0D0F12"
                fontSize={isSelected ? '2.4' : '2.0'}
                fontWeight="700"
                fontFamily="IBM Plex Mono, monospace"
                className="pointer-events-none"
              >
                {m.index}
              </text>
            </g>
          );
        })}
      </svg>

      {/* Subtle corner map title & legend */}
      <div className="pointer-events-none absolute top-3.5 left-4 flex items-center gap-2 text-xs text-[#9AA4B2]">
        <span className="font-medium text-[#ECEFF4]">{layout.name}</span>
        <span aria-hidden="true">·</span>
        <span>Вид сверху (2D)</span>
      </div>

      <div className="pointer-events-none absolute bottom-3 left-4 right-4 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#8B95A5]">
        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#E5484D]" />
            Критичная
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#E5A024]" />
            Важная
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#5B9BD5]" />
            Мелкая
          </span>
        </div>
        <span>Треугольник → стрелка: вектор угрозы</span>
      </div>
    </div>
  );
}
