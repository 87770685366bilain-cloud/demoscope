import type { CS2Map, MistakeCategory, MistakeSeverity } from '../types';

export interface MapWall {
  x: number; // center x (0..100)
  y: number; // center y (0..100)
  w: number; // width
  h: number; // depth/height in 2D
  height: number; // 3D wall height
  kind?: 'wall' | 'box' | 'platform';
  elevation?: number; // base Y offset in 3D
}

export interface MapSite {
  label: string;
  x: number;
  y: number;
  w: number;
  h: number;
  kind: 'bomb' | 'spawn_ct' | 'spawn_t';
}

export interface MapCallout {
  label: string;
  x: number;
  y: number;
  keywords: string[];
}

export interface TacticalMapLayout {
  id: string;
  name: string;
  walls: MapWall[];
  sites: MapSite[];
  callouts: MapCallout[];
}

export interface MapMistakeMarker {
  id: string;
  index: number;
  title: string;
  severity: MistakeSeverity;
  category: MistakeCategory;
  timestamp: string;
  zoneName: string;
  x: number; // 0..100
  y: number; // 0..100
  enemyX: number | null;
  enemyY: number | null;
  elevation: number; // 0..2
  summary: string;
  howToFix: string;
}

const MIRAGE_LAYOUT: TacticalMapLayout = {
  id: 'mirage',
  name: 'Mirage',
  sites: [
    { label: 'Плент A', x: 74, y: 24, w: 18, h: 16, kind: 'bomb' },
    { label: 'Плент B', x: 22, y: 24, w: 18, h: 16, kind: 'bomb' },
    { label: 'CT Спавн', x: 50, y: 12, w: 16, h: 10, kind: 'spawn_ct' },
    { label: 'T Спавн', x: 50, y: 88, w: 18, h: 10, kind: 'spawn_t' },
  ],
  walls: [
    // Outer frame boundaries (architectural blocks)
    { x: 50, y: 4, w: 96, h: 2.5, height: 3.4, kind: 'wall' },
    { x: 50, y: 96, w: 96, h: 2.5, height: 3.4, kind: 'wall' },
    { x: 4, y: 50, w: 2.5, h: 92, height: 3.4, kind: 'wall' },
    { x: 96, y: 50, w: 2.5, h: 92, height: 3.4, kind: 'wall' },
    // Mid / Window / Connector dividers
    { x: 37, y: 44, w: 3, h: 26, height: 3.1, kind: 'wall' },
    { x: 63, y: 44, w: 3, h: 26, height: 3.1, kind: 'wall' },
    { x: 50, y: 31, w: 18, h: 3, height: 2.6, kind: 'wall' },
    // A site blocks: Tetris, Firebox, Triple, Palace edge
    { x: 72, y: 24, w: 4.5, h: 4.5, height: 1.9, kind: 'box' },
    { x: 80, y: 19, w: 4, h: 4, height: 2.2, kind: 'box' },
    { x: 76, y: 38, w: 12, h: 2.8, height: 2.9, kind: 'wall' },
    { x: 87, y: 54, w: 10, h: 14, height: 3.2, kind: 'wall' },
    // B site blocks: Van, Bench, Market wall
    { x: 24, y: 25, w: 5, h: 3.5, height: 1.8, kind: 'box' },
    { x: 16, y: 19, w: 4.5, h: 3, height: 1.6, kind: 'box' },
    { x: 21, y: 42, w: 16, h: 2.6, height: 3.0, kind: 'wall' },
    { x: 15, y: 66, w: 14, h: 12, height: 3.1, kind: 'wall' },
    // Mid boxes
    { x: 50, y: 55, w: 4.5, h: 4.5, height: 1.7, kind: 'box' },
    { x: 57, y: 69, w: 5, h: 3, height: 1.8, kind: 'box' },
    // Palace raised platform visual hint
    { x: 86, y: 34, w: 8, h: 8, height: 0.7, kind: 'platform', elevation: 0 },
  ],
  callouts: [
    { label: 'Плент A', x: 74, y: 24, keywords: ['плент a', 'а сайт', 'сайт а', 'тетрис', 'дефолт', 'файрбокс', 'трипл'] },
    { label: 'Плент B', x: 22, y: 24, keywords: ['плент b', 'б сайт', 'сайт б', 'фургон', 'скамья', 'б плент'] },
    { label: 'Палас', x: 85, y: 35, keywords: ['палас', 'палсы', 'дворец', 'palace'] },
    { label: 'Яма / Рампа', x: 78, y: 51, keywords: ['яма', 'рампа', 'ramp'] },
    { label: 'Джангл', x: 60, y: 26, keywords: ['джангл', 'jungle'] },
    { label: 'Коннектор', x: 60, y: 40, keywords: ['коннектор', 'кон', 'connector'] },
    { label: 'Окно', x: 50, y: 36, keywords: ['окно', 'window', 'мид окно'] },
    { label: 'Мид', x: 50, y: 55, keywords: ['мид', 'шорт', 'mid', 'топ мид'] },
    { label: 'Шорт', x: 40, y: 37, keywords: ['шорт', 'кот', 'catwalk'] },
    { label: 'Апартаменты', x: 16, y: 50, keywords: ['апсы', 'апартаменты', 'ковры', 'apartments'] },
    { label: 'Маркет', x: 33, y: 17, keywords: ['маркет', 'кухня', 'kitchen'] },
    { label: 'CT Спавн', x: 50, y: 12, keywords: ['ct', 'кт', 'спавн'] },
    { label: 'T Спавн', x: 50, y: 88, keywords: ['т спавн', 't spawn', 'база'] },
  ],
};

const DUST2_LAYOUT: TacticalMapLayout = {
  id: 'dust2',
  name: 'Dust II',
  sites: [
    { label: 'Плент A', x: 78, y: 22, w: 18, h: 16, kind: 'bomb' },
    { label: 'Плент B', x: 19, y: 22, w: 18, h: 16, kind: 'bomb' },
    { label: 'CT Спавн', x: 52, y: 18, w: 16, h: 9, kind: 'spawn_ct' },
    { label: 'T Спавн', x: 44, y: 88, w: 18, h: 9, kind: 'spawn_t' },
  ],
  walls: [
    { x: 50, y: 4, w: 96, h: 2.5, height: 3.4, kind: 'wall' },
    { x: 50, y: 96, w: 96, h: 2.5, height: 3.4, kind: 'wall' },
    { x: 4, y: 50, w: 2.5, h: 92, height: 3.4, kind: 'wall' },
    { x: 96, y: 50, w: 2.5, h: 92, height: 3.4, kind: 'wall' },
    // Long wall
    { x: 74, y: 55, w: 3, h: 32, height: 3.3, kind: 'wall' },
    // Mid doors divider
    { x: 35, y: 42, w: 3, h: 28, height: 3.2, kind: 'wall' },
    { x: 60, y: 40, w: 3, h: 22, height: 3.2, kind: 'wall' },
    // Tunnel block
    { x: 20, y: 56, w: 18, h: 3, height: 3.0, kind: 'wall' },
    // Xbox / A / B cover
    { x: 47, y: 52, w: 4.5, h: 4.5, height: 1.9, kind: 'box' },
    { x: 77, y: 21, w: 4.8, h: 4.2, height: 1.8, kind: 'box' },
    { x: 21, y: 23, w: 5.2, h: 3.8, height: 1.8, kind: 'box' },
    { x: 86, y: 46, w: 5, h: 3.2, height: 1.7, kind: 'box' },
    { x: 45, y: 28, w: 10, h: 2.5, height: 2.9, kind: 'wall' },
    { x: 14, y: 36, w: 10, h: 2.5, height: 2.8, kind: 'wall' },
  ],
  callouts: [
    { label: 'Лонг A', x: 84, y: 56, keywords: ['лонг', 'длина', 'яма', 'long'] },
    { label: 'Плент A', x: 78, y: 22, keywords: ['плент a', 'а сайт', 'сайт а', 'гусь'] },
    { label: 'Шорт A', x: 63, y: 32, keywords: ['шорт', 'зиг', 'short', 'catwalk'] },
    { label: 'Мид', x: 48, y: 50, keywords: ['мид', 'xbox', 'иксбокс', 'двери', 'mid'] },
    { label: 'Плент B', x: 19, y: 22, keywords: ['плент b', 'б сайт', 'сайт б', 'машина', 'окно б'] },
    { label: 'Тёмка', x: 18, y: 46, keywords: ['тёмка', 'темка', 'тоннель', 'tunnel'] },
    { label: 'CT Спавн', x: 52, y: 18, keywords: ['ct', 'кт'] },
    { label: 'T Спавн', x: 44, y: 88, keywords: ['t спавн', 'т спавн', 'база'] },
  ],
};

const INFERNO_LAYOUT: TacticalMapLayout = {
  id: 'inferno',
  name: 'Inferno',
  sites: [
    { label: 'Плент A', x: 76, y: 36, w: 18, h: 16, kind: 'bomb' },
    { label: 'Плент B', x: 24, y: 24, w: 18, h: 16, kind: 'bomb' },
    { label: 'CT Спавн', x: 68, y: 14, w: 14, h: 10, kind: 'spawn_ct' },
    { label: 'T Спавн', x: 18, y: 84, w: 16, h: 10, kind: 'spawn_t' },
  ],
  walls: [
    { x: 50, y: 4, w: 96, h: 2.5, height: 3.4, kind: 'wall' },
    { x: 50, y: 96, w: 96, h: 2.5, height: 3.4, kind: 'wall' },
    { x: 4, y: 50, w: 2.5, h: 92, height: 3.4, kind: 'wall' },
    { x: 96, y: 50, w: 2.5, h: 92, height: 3.4, kind: 'wall' },
    // Banana corridor
    { x: 18, y: 54, w: 3, h: 32, height: 3.2, kind: 'wall' },
    { x: 35, y: 50, w: 3, h: 28, height: 3.2, kind: 'wall' },
    // Apps / Mid divider
    { x: 58, y: 56, w: 3, h: 24, height: 3.2, kind: 'wall' },
    { x: 54, y: 32, w: 14, h: 3, height: 3.0, kind: 'wall' },
    // Boxes / coils / fountain
    { x: 23, y: 23, w: 4.5, h: 4.5, height: 1.9, kind: 'box' },
    { x: 27, y: 48, w: 4, h: 3.2, height: 1.5, kind: 'box' },
    { x: 75, y: 35, w: 4.5, h: 4.5, height: 1.8, kind: 'box' },
    { x: 82, y: 60, w: 10, h: 14, height: 3.1, kind: 'wall' },
  ],
  callouts: [
    { label: 'Банан', x: 26, y: 54, keywords: ['банан', 'banana', 'бревна', 'дрова'] },
    { label: 'Плент B', x: 24, y: 24, keywords: ['плент b', 'б сайт', 'фонтан', 'гроб', 'гробы'] },
    { label: 'Мид', x: 47, y: 60, keywords: ['мид', 'альт мид', 'mid'] },
    { label: 'Плент A', x: 76, y: 36, keywords: ['плент a', 'а сайт', 'пески', 'балкон', 'яма', 'кладбище'] },
    { label: 'Апартаменты', x: 78, y: 64, keywords: ['апсы', 'апартаменты', 'ковры', 'балкон'] },
    { label: 'Библиотека', x: 68, y: 22, keywords: ['библ', 'арка', 'arch'] },
    { label: 'CT Спавн', x: 68, y: 14, keywords: ['ct', 'кт'] },
    { label: 'T Спавн', x: 18, y: 84, keywords: ['t спавн', 'т спавн'] },
  ],
};

const GENERIC_LAYOUT: TacticalMapLayout = {
  id: 'generic',
  name: 'Тактическая арена',
  sites: [
    { label: 'Плент A', x: 75, y: 26, w: 18, h: 16, kind: 'bomb' },
    { label: 'Плент B', x: 25, y: 26, w: 18, h: 16, kind: 'bomb' },
    { label: 'CT Спавн', x: 50, y: 12, w: 16, h: 9, kind: 'spawn_ct' },
    { label: 'T Спавн', x: 50, y: 88, w: 18, h: 9, kind: 'spawn_t' },
  ],
  walls: [
    { x: 50, y: 4, w: 96, h: 2.5, height: 3.4, kind: 'wall' },
    { x: 50, y: 96, w: 96, h: 2.5, height: 3.4, kind: 'wall' },
    { x: 4, y: 50, w: 2.5, h: 92, height: 3.4, kind: 'wall' },
    { x: 96, y: 50, w: 2.5, h: 92, height: 3.4, kind: 'wall' },
    { x: 37, y: 46, w: 3, h: 28, height: 3.1, kind: 'wall' },
    { x: 63, y: 46, w: 3, h: 28, height: 3.1, kind: 'wall' },
    { x: 50, y: 31, w: 12, h: 2.5, height: 2.6, kind: 'wall' },
    { x: 75, y: 26, w: 4.5, h: 4.5, height: 1.8, kind: 'box' },
    { x: 25, y: 26, w: 4.5, h: 4.5, height: 1.8, kind: 'box' },
    { x: 50, y: 56, w: 4.5, h: 4.5, height: 1.8, kind: 'box' },
    { x: 20, y: 60, w: 10, h: 3, height: 2.8, kind: 'wall' },
    { x: 80, y: 60, w: 10, h: 3, height: 2.8, kind: 'wall' },
  ],
  callouts: [
    { label: 'Плент A', x: 75, y: 26, keywords: ['плент a', 'а сайт', 'сайт а'] },
    { label: 'Плент B', x: 25, y: 26, keywords: ['плент b', 'б сайт', 'сайт б'] },
    { label: 'Мид', x: 50, y: 54, keywords: ['мид', 'центр', 'mid'] },
    { label: 'Коннектор', x: 62, y: 40, keywords: ['коннектор', 'перетяг', 'ротац'] },
    { label: 'Левый фланг', x: 24, y: 52, keywords: ['фланг', 'банан', 'апсы', 'тёмка'] },
    { label: 'Правый фланг', x: 76, y: 52, keywords: ['лонг', 'рампа', 'яма', 'палас'] },
    { label: 'CT Спавн', x: 50, y: 12, keywords: ['ct', 'кт'] },
    { label: 'T Спавн', x: 50, y: 88, keywords: ['t спавн', 'т спавн'] },
  ],
};

export function getMapLayout(mapName: CS2Map | string): TacticalMapLayout {
  const normalized = (mapName || '').toLowerCase();
  if (normalized.includes('mirage')) return MIRAGE_LAYOUT;
  if (normalized.includes('dust')) return DUST2_LAYOUT;
  if (normalized.includes('inferno')) return INFERNO_LAYOUT;
  return { ...GENERIC_LAYOUT, name: mapName && mapName !== 'Другая / не указана' ? mapName : 'Тактическая арена' };
}

const FALLBACK_SLOTS: Array<{ x: number; y: number; ex: number; ey: number; zone: string }> = [
  { x: 50, y: 58, ex: 50, ey: 34, zone: 'Мид' },
  { x: 70, y: 36, ex: 84, ey: 24, zone: 'Плент A' },
  { x: 28, y: 38, ex: 20, ey: 22, zone: 'Плент B' },
  { x: 62, y: 48, ex: 75, ey: 28, zone: 'Коннектор' },
  { x: 34, y: 58, ex: 22, ey: 32, zone: 'Фланг B' },
  { x: 76, y: 56, ex: 82, ey: 30, zone: 'Фланг A' },
  { x: 46, y: 26, ex: 72, ey: 24, zone: 'Ротация CT' },
  { x: 54, y: 74, ex: 50, ey: 50, zone: 'Выход T' },
];

export function resolveMistakeMarkers(
  mistakes: Array<{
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
  }>,
  layout: TacticalMapLayout
): MapMistakeMarker[] {
  return mistakes.map((m, idx) => {
    const hasCoords =
      typeof m.mapX === 'number' &&
      Number.isFinite(m.mapX) &&
      typeof m.mapY === 'number' &&
      Number.isFinite(m.mapY);

    let x: number;
    let y: number;
    let zoneName = m.zoneName?.trim() || '';
    let enemyX: number | null = typeof m.enemyX === 'number' && Number.isFinite(m.enemyX) ? clampCoord(m.enemyX) : null;
    let enemyY: number | null = typeof m.enemyY === 'number' && Number.isFinite(m.enemyY) ? clampCoord(m.enemyY) : null;

    if (hasCoords) {
      x = clampCoord(m.mapX!);
      y = clampCoord(m.mapY!);
      if (!zoneName) zoneName = findNearestCallout(x, y, layout);
    } else {
      const text = `${m.title} ${m.whatHappened} ${m.zoneName || ''}`.toLowerCase();
      const matched = layout.callouts.find((c) => c.keywords.some((kw) => text.includes(kw)));
      if (matched) {
        // Subtle spiral offset so stacked mistakes on the same callout stay clickable
        const angle = idx * 1.45;
        const radius = (idx % 3) * 3.2;
        x = clampCoord(matched.x + Math.cos(angle) * radius);
        y = clampCoord(matched.y + Math.sin(angle) * radius);
        if (!zoneName) zoneName = matched.label;
      } else {
        const slot = FALLBACK_SLOTS[idx % FALLBACK_SLOTS.length];
        x = clampCoord(slot.x + (Math.floor(idx / FALLBACK_SLOTS.length) * 4 - 0));
        y = clampCoord(slot.y);
        if (!zoneName) zoneName = slot.zone;
        if (enemyX === null && enemyY === null) {
          enemyX = slot.ex;
          enemyY = slot.ey;
        }
      }
    }

    if (enemyX === null || enemyY === null) {
      // Give critical/major mistakes a clean default threat sightline arrow
      if (m.severity === 'critical' || m.severity === 'major') {
        const dx = 50 - x;
        const dy = 24 - y;
        const len = Math.hypot(dx, dy) || 1;
        enemyX = clampCoord(x + (dx / len) * 16);
        enemyY = clampCoord(y + (dy / len) * 16);
      }
    }

    return {
      id: m.id || `m-${idx}`,
      index: idx + 1,
      title: m.title,
      severity: m.severity,
      category: m.category,
      timestamp: m.timestamp || 'Ситуация',
      zoneName: zoneName || 'Сектор',
      x,
      y,
      enemyX,
      enemyY,
      elevation: typeof m.elevation === 'number' && Number.isFinite(m.elevation) ? Math.max(0, Math.min(2, m.elevation)) : 0,
      summary: m.whatHappened,
      howToFix: m.howToFix,
    };
  });
}

function clampCoord(val: number): number {
  return Math.max(9, Math.min(91, val));
}

function findNearestCallout(x: number, y: number, layout: TacticalMapLayout): string {
  let best = layout.callouts[0]?.label || 'Сектор';
  let bestDist = Infinity;
  for (const c of layout.callouts) {
    const d = Math.hypot(c.x - x, c.y - y);
    if (d < bestDist) {
      bestDist = d;
      best = c.label;
    }
  }
  return best;
}
