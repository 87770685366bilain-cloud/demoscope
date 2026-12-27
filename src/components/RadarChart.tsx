import type { DimensionScore } from '../types';

interface RadarChartProps {
  dimensions: DimensionScore[];
}

export function RadarChart({ dimensions }: RadarChartProps) {
  const size = 340;
  const center = size / 2;
  const maxRadius = 112;
  const levels = [25, 50, 75, 100];

  const items = dimensions.slice(0, 6);
  const total = Math.max(items.length, 3);

  const getPoint = (index: number, valuePercent: number) => {
    const angle = (Math.PI * 2 * index) / total - Math.PI / 2;
    const r = (Math.max(0, Math.min(100, valuePercent)) / 100) * maxRadius;
    return {
      x: center + Math.cos(angle) * r,
      y: center + Math.sin(angle) * r,
    };
  };

  const dataPolygon = items
    .map((d, i) => {
      const p = getPoint(i, d.score);
      return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
    })
    .join(' ');

  const shortLabel = (label: string, key: string) => {
    if (key === 'game_sense') return 'Геймсенс';
    if (key === 'positioning') return 'Позиция';
    if (key === 'aim_crosshair') return 'Прицел';
    if (key === 'timing') return 'Тайминг';
    if (key === 'utility') return 'Гранаты';
    if (key === 'economy_team') return 'Команда';
    return label.split(' ')[0];
  };

  return (
    <div className="flex flex-col items-center justify-center w-full">
      <svg
        viewBox={`0 0 ${size} ${size}`}
        className="w-full max-w-[340px] h-auto select-none"
        role="img"
        aria-label="Диаграмма шести показателей игры в CS2"
      >
        {levels.map((lvl) => {
          const pts = items
            .map((_, i) => {
              const p = getPoint(i, lvl);
              return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
            })
            .join(' ');
          return (
            <polygon
              key={lvl}
              points={pts}
              fill="none"
              stroke={lvl === 100 ? '#323A47' : '#222831'}
              strokeWidth={lvl === 100 ? 1.25 : 1}
            />
          );
        })}

        {items.map((_, i) => {
          const outer = getPoint(i, 100);
          return (
            <line
              key={i}
              x1={center}
              y1={center}
              x2={outer.x}
              y2={outer.y}
              stroke="#262C36"
              strokeWidth={1}
            />
          );
        })}

        <polygon
          points={dataPolygon}
          fill="#E5A024"
          fillOpacity={0.18}
          stroke="#E5A024"
          strokeWidth={2}
          strokeLinejoin="round"
        />

        {items.map((d, i) => {
          const pt = getPoint(i, d.score);
          const lblPt = getPoint(i, 126);
          const textAnchor =
            lblPt.x < center - 12 ? 'end' : lblPt.x > center + 12 ? 'start' : 'middle';
          return (
            <g key={d.key}>
              <circle cx={pt.x} cy={pt.y} r={4} fill="#E5A024" stroke="#0D0F12" strokeWidth={1.5} />
              <text
                x={lblPt.x}
                y={lblPt.y - 4}
                textAnchor={textAnchor}
                fill="#D4DAE3"
                fontSize={12}
                fontWeight={500}
                fontFamily="IBM Plex Sans, system-ui, sans-serif"
              >
                {shortLabel(d.label, d.key)}
              </text>
              <text
                x={lblPt.x}
                y={lblPt.y + 12}
                textAnchor={textAnchor}
                fill="#E5A024"
                fontSize={12}
                fontWeight={600}
                fontFamily="IBM Plex Mono, monospace"
              >
                {d.score}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
