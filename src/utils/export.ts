import { getMapLayout, resolveMistakeMarkers } from '../data/mapLayouts';
import { CATEGORY_LABELS, SEVERITY_LABELS, type SavedAnalysis } from '../types';

function escapeHtml(text: string): string {
  return String(text ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function triggerBlobDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function downloadDemoScopeApp(): Promise<void> {
  const resp = await fetch('/api/download-app');
  if (!resp.ok) {
    let msg = 'Не удалось скачать архив DemoScope.';
    try {
      const data = await resp.json();
      if (data?.error) msg = String(data.error);
    } catch {
      // ignore json parse error
    }
    throw new Error(msg);
  }
  const blob = await resp.blob();
  triggerBlobDownload(blob, 'DemoScope-CS2.zip');
}

export function downloadReportJson(analysis: SavedAnalysis): void {
  const payload = JSON.stringify(analysis, null, 2);
  const blob = new Blob([payload], { type: 'application/json;charset=utf-8' });
  const datePart = analysis.createdAt.slice(0, 10);
  triggerBlobDownload(blob, `demoscope-report-${datePart}.json`);
}

export function downloadReportHtml(analysis: SavedAnalysis): void {
  const { context, result } = analysis;
  const layout = getMapLayout(context.map);
  const markers = resolveMistakeMarkers(result.mistakes, layout);

  const sevColor = (s: string) => (s === 'critical' ? '#E5484D' : s === 'major' ? '#E5A024' : '#5B9BD5');

  const mapSvg = `
    <svg viewBox="0 0 100 100" style="width:100%;max-width:520px;background:#101318;border:1px solid #262C36;border-radius:10px;display:block;">
      ${layout.sites
        .map(
          (s) => `
          <rect x="${s.x - s.w / 2}" y="${s.y - s.h / 2}" width="${s.w}" height="${s.h}" rx="1.2"
            fill="${s.kind === 'bomb' ? 'rgba(229,160,36,0.09)' : 'rgba(91,155,213,0.08)'}"
            stroke="${s.kind === 'bomb' ? '#E5A024' : '#5B9BD5'}" stroke-width="0.35" />
          <text x="${s.x}" y="${s.y + 0.9}" text-anchor="middle" fill="#D4DAE3" font-size="2.3">${escapeHtml(s.label)}</text>`
        )
        .join('')}
      ${layout.walls
        .map(
          (w) =>
            `<rect x="${w.x - w.w / 2}" y="${w.y - w.h / 2}" width="${w.w}" height="${w.h}" fill="${w.kind === 'box' ? '#2B3340' : '#202630'}" stroke="#3C4657" stroke-width="0.25" />`
        )
        .join('')}
      ${markers
        .map((m) =>
          m.enemyX !== null && m.enemyY !== null
            ? `<line x1="${m.enemyX}" y1="${m.enemyY}" x2="${m.x}" y2="${m.y}" stroke="${sevColor(m.severity)}" stroke-width="0.5" stroke-dasharray="1.4 0.9" />`
            : ''
        )
        .join('')}
      ${markers
        .map(
          (m) => `
          <circle cx="${m.x}" cy="${m.y}" r="2.7" fill="${sevColor(m.severity)}" stroke="#FFFFFF" stroke-width="0.4" />
          <text x="${m.x}" y="${m.y + 0.85}" text-anchor="middle" fill="#0D0F12" font-size="2.2" font-weight="700" font-family="monospace">${m.index}</text>`
        )
        .join('')}
    </svg>`;

  const html = `<!doctype html>
<html lang="ru">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>DemoScope — ${escapeHtml(context.title || context.map)}</title>
  <style>
    body { margin:0; padding:32px 20px; background:#0D0F12; color:#ECEFF4; font-family:system-ui,-apple-system,sans-serif; line-height:1.55; }
    .wrap { max-width:980px; margin:0 auto; }
    h1,h2,h3 { margin:0 0 10px; font-weight:600; }
    h1 { font-size:28px; }
    h2 { font-size:20px; margin-top:32px; padding-bottom:8px; border-bottom:1px solid #222831; }
    p { margin:0 0 10px; color:#C8D0DC; }
    .meta { font-size:13px; color:#8B95A5; margin-bottom:12px; }
    .card { background:#14171C; border:1px solid #262C36; border-radius:12px; padding:18px; margin-top:16px; }
    .score { font-size:36px; font-weight:700; color:#E5A024; font-family:monospace; }
    .grid { display:grid; grid-template-columns:repeat(auto-fit,minmax(260px,1fr)); gap:16px; }
    .bar { height:6px; background:#222832; border-radius:4px; overflow:hidden; margin:6px 0; }
    .bar > i { display:block; height:100%; background:#E5A024; }
    .mistake { padding:16px 0; border-bottom:1px solid #222831; }
    table { width:100%; border-collapse:collapse; margin-top:12px; font-size:14px; }
    th,td { text-align:left; padding:10px 12px; border-bottom:1px solid #222831; vertical-align:top; }
    th { color:#8B95A5; font-weight:500; font-size:12px; }
  </style>
</head>
<body>
  <div class="wrap">
    <div class="meta">DemoScope · ${escapeHtml(context.map)} · ${escapeHtml(context.side)} · ${escapeHtml(context.role)} · ${escapeHtml(new Date(analysis.createdAt).toLocaleString('ru-RU'))}</div>
    <h1>${escapeHtml(context.title || `Разбор игры — ${context.map}`)}</h1>
    <p>${escapeHtml(result.summary)}</p>
    <div class="card">
      <div class="score">${result.overallScore} / 100</div>
      <div class="meta">${escapeHtml(result.estimatedLevel)}</div>
      <p><strong>Вердикт по геймсенсу:</strong> ${escapeHtml(result.gameSenseVerdict)}</p>
      <p><strong>Привычка №1 на исправление:</strong> ${escapeHtml(result.priorityHabit)}</p>
      <p class="meta">Основа оценки: ${escapeHtml(result.inputBasisNote)}</p>
    </div>

    <h2>Профиль показателей</h2>
    <div class="grid">
      ${result.dimensions
        .map(
          (d) => `
        <div class="card" style="margin-top:0;">
          <div style="display:flex;justify-content:space-between;"><strong>${escapeHtml(d.label)}</strong><span style="color:#E5A024;font-family:monospace;">${d.score}</span></div>
          <div class="bar"><i style="width:${Math.max(4, Math.min(100, d.score))}%"></i></div>
          <p style="font-size:13px;color:#9AA4B2;margin:0;">${escapeHtml(d.comment)}</p>
        </div>`
        )
        .join('')}
    </div>

    <h2>2D карта ошибок (${escapeHtml(layout.name)})</h2>
    <div style="margin-top:14px;">${mapSvg}</div>

    <h2>Найденные ошибки (${result.mistakes.length})</h2>
    ${result.mistakes
      .map(
        (m, i) => `
      <div class="mistake">
        <div class="meta">${String(i + 1).padStart(2, '0')}. <span style="color:${sevColor(m.severity)};font-weight:600;">${escapeHtml(SEVERITY_LABELS[m.severity])}</span> · ${escapeHtml(CATEGORY_LABELS[m.category] || m.categoryLabel)} · ${escapeHtml(m.timestamp || 'Ситуация')}${m.zoneName ? ` · ${escapeHtml(m.zoneName)}` : ''}</div>
        <h3>${escapeHtml(m.title)}</h3>
        <p><strong>Что произошло:</strong> ${escapeHtml(m.whatHappened)}</p>
        <p><strong>Почему наказывается:</strong> ${escapeHtml(m.whyItMatters)}</p>
        <p style="color:#F5CE7A;"><strong>Как исправить:</strong> ${escapeHtml(m.howToFix)}</p>
      </div>`
      )
      .join('')}

    <h2>План тренировок на 7 дней</h2>
    <table>
      <thead><tr><th>День</th><th>Фокус</th><th>Упражнение</th><th>Время</th></tr></thead>
      <tbody>
        ${result.trainingPlan
          .map(
            (t) =>
              `<tr><td style="color:#E5A024;font-family:monospace;white-space:nowrap;">${escapeHtml(t.day)}</td><td><strong>${escapeHtml(t.focus)}</strong></td><td>${escapeHtml(t.drill)}</td><td style="font-family:monospace;white-space:nowrap;">${escapeHtml(t.duration)}</td></tr>`
          )
          .join('')}
      </tbody>
    </table>
  </div>
</body>
</html>`;

  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const datePart = analysis.createdAt.slice(0, 10);
  triggerBlobDownload(blob, `demoscope-report-${datePart}.html`);
}
