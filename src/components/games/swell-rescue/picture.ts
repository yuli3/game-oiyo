// Swell Rescue: the picture to share, made from the sea on screen at the moment the call was won.
export interface PictureText { title: string; name: string; line: string; stars: number; site: string }

const SIDE = 1080;
const FONT = '"Pretendard Variable", Pretendard, system-ui, -apple-system, "Segoe UI", sans-serif';

/** Copy what is on the canvas now. Call it straight after a frame was drawn, before the browser clears it. */
export function grab(canvas: HTMLCanvasElement): HTMLCanvasElement | null {
  const out = document.createElement('canvas');
  out.width = out.height = SIDE;
  const g = out.getContext('2d');
  if (!g || !canvas.width || !canvas.height) return null;
  const k = Math.max(SIDE / canvas.width, SIDE / canvas.height), w = canvas.width * k, h = canvas.height * k;
  g.imageSmoothingQuality = 'high';
  g.drawImage(canvas, (SIDE - w) / 2, (SIDE - h) / 2, w, h);
  return out;
}

function star(g: CanvasRenderingContext2D, x: number, y: number, r: number) {
  g.beginPath();
  for (let i = 0; i < 10; i += 1) { const a = (i * Math.PI) / 5 - Math.PI / 2, d = i % 2 ? r * 0.45 : r; g.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d); }
  g.closePath();
}

/** Words over the photograph. Long names shrink to fit. */
export function letter(photo: HTMLCanvasElement, t: PictureText): Promise<Blob | null> {
  const out = document.createElement('canvas');
  out.width = out.height = SIDE;
  const g = out.getContext('2d');
  if (!g) return Promise.resolve(null);
  g.drawImage(photo, 0, 0);
  const shade = g.createLinearGradient(0, SIDE * 0.5, 0, SIDE);
  shade.addColorStop(0, 'rgba(7,19,27,0)');
  shade.addColorStop(0.55, 'rgba(7,19,27,.72)');
  shade.addColorStop(1, 'rgba(7,19,27,.94)');
  g.fillStyle = shade;
  g.fillRect(0, SIDE * 0.5, SIDE, SIDE * 0.5);
  const text = (s: string, y: number, size: number, weight: number, color: string, align: CanvasTextAlign = 'left') => {
    let px = size;
    do { g.font = `${weight} ${px}px ${FONT}`; px -= 2; } while (g.measureText(s).width > SIDE - 128 && px > 18);
    g.fillStyle = color; g.textAlign = align; g.fillText(s, align === 'left' ? 64 : SIDE - 64, y);
  };
  g.shadowColor = 'rgba(7,19,27,.8)'; g.shadowBlur = 12;
  text(t.title, 772, 38, 800, '#ffd050');
  text(t.name, 860, 76, 900, '#f1f8fa');
  text(t.line, 928, 40, 700, '#f1f8fa');
  text(t.site, 1010, 30, 600, '#b9cfd8');
  for (let i = 0; i < 3; i += 1) { star(g, SIDE - 230 + i * 82, 996, 34); g.fillStyle = i < t.stars ? '#ffd050' : 'rgba(185,207,216,.35)'; g.fill(); }
  return new Promise((done) => { out.toBlob(done, 'image/jpeg', 0.92); });
}

/** Hands the picture to the phone's share sheet, or saves it. */
export async function send(blob: Blob, text: string, url: string): Promise<'shared' | 'saved' | 'no'> {
  const file = new File([blob], 'swell-rescue.jpg', { type: 'image/jpeg' });
  if (navigator.canShare?.({ files: [file] }) && window.matchMedia?.('(pointer: coarse)').matches) {
    try { await navigator.share({ files: [file], text: `${text}\n${url}` }); return 'shared'; } catch (e) { if ((e as Error).name === 'AbortError') return 'no'; }
  }
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = file.name;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(link.href), 4000);
  return 'saved';
}
