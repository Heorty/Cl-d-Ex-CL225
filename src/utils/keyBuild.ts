import { PartCategory, SavedBuild, WoodMode } from '../types';

export function resolveBuildWoods(
  build: Pick<SavedBuild, 'woodMode' | 'woods'>,
  fallbackWoodId = ''
): Record<PartCategory, string> {
  if (build.woodMode === 'per_part') {
    const fallback =
      build.woods?.uniform ||
      build.woods?.anneau ||
      build.woods?.tige ||
      build.woods?.panneton ||
      fallbackWoodId;
    return {
      anneau: build.woods?.anneau || fallback,
      tige: build.woods?.tige || fallback,
      panneton: build.woods?.panneton || fallback,
    };
  }
  const uniformId =
    build.woods?.uniform ||
    build.woods?.anneau ||
    build.woods?.tige ||
    build.woods?.panneton ||
    fallbackWoodId;
  return {
    anneau: uniformId,
    tige: uniformId,
    panneton: uniformId,
  };
}

export function getBuildSignature(params: {
  anneau: string;
  tige: string;
  panneton: string;
  woodMode: WoodMode;
  woods: SavedBuild['woods'];
}): string {
  const resolved = resolveBuildWoods({
    woodMode: params.woodMode,
    woods: params.woods,
  });
  return `${params.anneau}|${params.tige}|${params.panneton}|${resolved.anneau}|${resolved.tige}|${resolved.panneton}`;
}

export function formatWoodLabel(name: string): string {
  const lower = name.toLowerCase();
  if (lower.includes('chene') || lower.includes('chêne')) return 'Chêne';
  if (lower.includes('hetre') || lower.includes('hêtre')) return 'Hêtre';
  if (lower.includes('noyer')) return 'Noyer';
  return name;
}

function triggerDownload(href: string, filename: string) {
  const link = document.createElement('a');
  link.href = href;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

export async function downloadCanvasWithCaption(
  dataUrl: string,
  caption: string,
  filename: string
): Promise<void> {
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Image load failed'));
      el.src = dataUrl;
    });

    const width = img.naturalWidth || img.width || 1024;
    const height = img.naturalHeight || img.height || 768;
    const footerHeight = Math.max(54, Math.round(height * 0.095));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height + footerHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      triggerDownload(dataUrl, filename);
      return;
    }

    ctx.fillStyle = '#0c0a09';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, width, height);

    // Subtle amber accent line separating 3D render and caption bar
    ctx.fillStyle = 'rgba(245, 158, 11, 0.5)';
    ctx.fillRect(0, height, width, 2);

    const padX = Math.max(20, Math.round(width * 0.03));
    const fontSize = Math.max(14, Math.min(24, Math.round(footerHeight * 0.34)));
    const centerY = height + footerHeight / 2;

    ctx.textBaseline = 'middle';
    ctx.font = `700 ${fontSize}px "Plus Jakarta Sans", system-ui, sans-serif`;
    ctx.fillStyle = '#f59e0b';
    const leftText = "Clé d'Ex • Clun'ss 225";
    ctx.fillText(leftText, padX, centerY);

    const leftWidth = ctx.measureText(leftText).width;
    const maxRightWidth = Math.max(80, width - padX * 2 - leftWidth - 20);

    ctx.font = `500 ${Math.max(12, Math.round(fontSize * 0.88))}px "Plus Jakarta Sans", system-ui, sans-serif`;
    ctx.fillStyle = '#e7e5e4';
    ctx.textAlign = 'right';

    let rightText = caption;
    if (ctx.measureText(rightText).width > maxRightWidth) {
      while (rightText.length > 4 && ctx.measureText(rightText + '…').width > maxRightWidth) {
        rightText = rightText.slice(0, -1);
      }
      rightText = rightText + '…';
    }
    ctx.fillText(rightText, width - padX, centerY);

    const composited = canvas.toDataURL('image/png');
    triggerDownload(composited, filename);
  } catch {
    triggerDownload(dataUrl, filename);
  }
}
