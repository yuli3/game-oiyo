/** A picture to share: the scene as it was won, with the mission's name on it. */
export interface CardText {
  title: string;
  name: string;
  stars: boolean[];
  detail: string;
  site: string;
}

const W = 1200;
const H = 630;

export function drawCard(scene: HTMLCanvasElement, t: CardText): HTMLCanvasElement {
  const card = document.createElement('canvas');
  card.width = W;
  card.height = H;
  const g = card.getContext('2d')!;
  // Fill the card with the scene, cutting what does not fit.
  const k = Math.max(W / scene.width, H / scene.height);
  const [w, h] = [scene.width * k, scene.height * k];
  g.drawImage(scene, (W - w) / 2, (H - h) / 2, w, h);
  const shade = g.createLinearGradient(0, H * 0.35, 0, H);
  shade.addColorStop(0, 'rgba(5, 9, 13, 0)');
  shade.addColorStop(1, 'rgba(5, 9, 13, 0.92)');
  g.fillStyle = shade;
  g.fillRect(0, 0, W, H);
  const font = getComputedStyle(document.body).fontFamily;
  const write = (text: string, x: number, y: number, size: number, weight: number, colour: string, align: CanvasTextAlign = 'left') => {
    g.textAlign = align;
    g.fillStyle = colour;
    let s = size;
    do g.font = `${weight} ${s}px ${font}`;
    while (g.measureText(text).width > (align === 'left' ? W - 420 : 340) && (s -= 2) > 18);
    g.fillText(text, x, y);
  };
  write(t.title, 56, H - 150, 30, 700, '#ffc95c');
  write(t.name, 56, H - 82, 60, 900, '#f4efe2');
  write(t.detail, 56, H - 38, 28, 600, '#aab4ba');
  write(t.stars.map((s) => (s ? '★' : '☆')).join(' '), W - 56, H - 86, 56, 700, '#ffc95c', 'right');
  write(t.site, W - 56, H - 38, 26, 600, '#aab4ba', 'right');
  return card;
}

/** Hand the picture over: the share sheet on a phone, the clipboard elsewhere. False when neither can take it. */
export async function shareCard(card: HTMLCanvasElement, text: string): Promise<boolean> {
  const png = new Promise<Blob>((ok, no) => card.toBlob((b) => (b ? ok(b) : no(new Error('no picture'))), 'image/png'));
  if (window.matchMedia('(pointer: coarse)').matches && navigator.canShare) {
    const files = [new File([await png], 'true-orbit.png', { type: 'image/png' })];
    if (navigator.canShare({ files, text })) {
      try {
        await navigator.share({ files, text });
        return true;
      } catch (e) {
        // Closing the sheet is an answer, not a failure.
        if ((e as Error).name === 'AbortError') return true;
      }
    }
  }
  if (typeof ClipboardItem === 'undefined' || !navigator.clipboard?.write) return false;
  try {
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': png, 'text/plain': new Blob([text], { type: 'text/plain' }) })]);
    return true;
  } catch {
    return false;
  }
}
