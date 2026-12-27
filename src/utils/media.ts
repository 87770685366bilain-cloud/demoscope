import type { AttachedFrame } from '../types';

export function formatTimestamp(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  if (h > 0) {
    return `${h}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  }
  return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
}

export function formatFileSize(bytes: number): string {
  const gb = bytes / (1024 * 1024 * 1024);
  if (gb >= 1) {
    return `${gb.toFixed(2).replace('.', ',')} ГБ`;
  }
  const mb = bytes / (1024 * 1024);
  if (mb >= 1) {
    return `${mb.toFixed(1).replace('.', ',')} МБ`;
  }
  return `${Math.max(1, Math.round(bytes / 1024))} КБ`;
}

export function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Не удалось прочитать файл'));
    reader.readAsDataURL(file);
  });
}

export function stripDataUrlPrefix(dataUrl: string): string {
  const idx = dataUrl.indexOf(',');
  return idx >= 0 ? dataUrl.slice(idx + 1) : dataUrl;
}

export async function compressImageFile(file: File, maxWidth = 1024, quality = 0.78): Promise<AttachedFrame> {
  const dataUrl = await fileToDataUrl(file);
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error(`Не удалось загрузить изображение: ${file.name}`));
    el.src = dataUrl;
  });

  const scale = Math.min(1, maxWidth / img.width);
  const width = Math.round(img.width * scale);
  const height = Math.round(img.height * scale);

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Браузер не поддерживает обработку canvas');
  }
  ctx.drawImage(img, 0, 0, width, height);

  const compressedUrl = canvas.toDataURL('image/jpeg', quality);
  return {
    id: crypto.randomUUID(),
    label: file.name.replace(/\.[^/.]+$/, ''),
    timestampSeconds: null,
    mimeType: 'image/jpeg',
    dataUrl: compressedUrl,
    base64: stripDataUrlPrefix(compressedUrl),
    source: 'screenshot',
  };
}

export function captureVideoElementFrame(
  video: HTMLVideoElement,
  timestampSeconds: number,
  maxWidth = 1024,
  quality = 0.78
): AttachedFrame {
  const vw = video.videoWidth || 1280;
  const vh = video.videoHeight || 720;
  const scale = Math.min(1, maxWidth / vw);
  const width = Math.round(vw * scale);
  const height = Math.round(vh * scale);

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Не удалось создать кадр из видео');
  }
  ctx.drawImage(video, 0, 0, width, height);

  const dataUrl = canvas.toDataURL('image/jpeg', quality);
  const ts = Math.max(0, Math.round(timestampSeconds));
  return {
    id: crypto.randomUUID(),
    label: `Кадр ${formatTimestamp(ts)}`,
    timestampSeconds: ts,
    mimeType: 'image/jpeg',
    dataUrl,
    base64: stripDataUrlPrefix(dataUrl),
    source: 'extracted_frame',
  };
}

export interface ExtractFramesOptions {
  count?: number;
  startTime?: number;
  endTime?: number;
  onProgress?: (current: number, total: number, timestampSeconds: number) => void;
}

export async function extractVideoKeyframes(
  objectUrl: string,
  options: ExtractFramesOptions = {}
): Promise<{ duration: number; frames: AttachedFrame[] }> {
  const { count = 12, startTime, endTime, onProgress } = options;

  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  video.preload = 'metadata';
  video.src = objectUrl;

  await new Promise<void>((resolve, reject) => {
    const timer = window.setTimeout(() => {
      cleanup();
      reject(new Error('Видео открывается слишком долго. Попробуйте формат MP4 (H.264) или WebM.'));
    }, 15000);
    const onLoaded = () => {
      cleanup();
      resolve();
    };
    const onError = () => {
      cleanup();
      reject(new Error('Браузер не смог декодировать это видео. Используйте MP4 (H.264), WebM или MOV.'));
    };
    const cleanup = () => {
      window.clearTimeout(timer);
      video.removeEventListener('loadedmetadata', onLoaded);
      video.removeEventListener('error', onError);
    };
    video.addEventListener('loadedmetadata', onLoaded);
    video.addEventListener('error', onError);
  });

  const duration = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 10;
  const rangeStart = Math.max(0, Math.min(startTime ?? 0, Math.max(0, duration - 0.5)));
  const rangeEnd = Math.max(
    rangeStart + 0.5,
    Math.min(endTime ?? duration, Math.max(0.5, duration - 0.1))
  );
  const span = rangeEnd - rangeStart;

  const actualCount = span < 6 ? Math.max(2, Math.floor(span)) : count;
  const frames: AttachedFrame[] = [];

  for (let i = 0; i < actualCount; i++) {
    const ratio = actualCount === 1 ? 0.5 : (i + 0.5) / actualCount;
    const targetTime = Math.min(rangeStart + span * ratio, Math.max(0.1, duration - 0.1));

    onProgress?.(i + 1, actualCount, targetTime);

    await new Promise<void>((resolve) => {
      const timeout = window.setTimeout(() => {
        video.removeEventListener('seeked', onSeeked);
        resolve();
      }, 6000);
      const onSeeked = () => {
        window.clearTimeout(timeout);
        video.removeEventListener('seeked', onSeeked);
        resolve();
      };
      video.addEventListener('seeked', onSeeked);
      video.currentTime = targetTime;
    });

    try {
      frames.push(captureVideoElementFrame(video, targetTime, 1024, 0.78));
    } catch {
      // Skip unreadable frame
    }
  }

  video.src = '';
  video.load();
  return { duration, frames };
}
