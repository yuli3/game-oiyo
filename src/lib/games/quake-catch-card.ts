import { generateQrMatrix } from "./challenge-qr";

export interface NoodleCard {
  title: string; line: string; rank: string; score: string; stats: readonly string[];
  call: string; url: string; art: HTMLImageElement | null; font: string;
}

/** 「라면 지키기」 결과 카드 1080×1350. 문구는 모두 고른 언어로 받는다. */
export function drawNoodleCard(card: NoodleCard): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = 1080;
  canvas.height = 1350;
  const ctx = canvas.getContext("2d");
  if (!ctx) return canvas;
  ctx.fillStyle = "#07101f";
  ctx.fillRect(0, 0, 1080, 1350);

  // 컵을 중심으로 퍼지는 P파와 S파
  const ring = (r: number, color: string, width: number, alpha: number) => {
    ctx.globalAlpha = alpha;
    ctx.beginPath();
    ctx.arc(540, 515, r, 0, Math.PI * 2);
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke();
  };
  ring(330, "#f26430", 16, 1);
  ring(290, "#f26430", 4, 0.35);
  ring(480, "#38d9f5", 10, 0.9);
  ring(435, "#38d9f5", 3, 0.3);
  ctx.globalAlpha = 1;
  if (card.art) ctx.drawImage(card.art, 310, 275, 460, 460);

  const text = (str: string, x: number, y: number, px: number, color: string, weight: number, align: CanvasTextAlign = "center", maxW = 940) => {
    ctx.textAlign = align;
    ctx.textBaseline = "alphabetic";
    ctx.fillStyle = color;
    let size = px;
    do { ctx.font = `${weight} ${size}px ${card.font}`; size -= 2; } while (ctx.measureText(str).width > maxW && size > 20);
    ctx.fillText(str, x, y);
  };
  text(card.title, 540, 120, 64, "#f1f5f9", 700);
  // 아래쪽은 파면을 눌러 글자가 또렷하게
  const fade = ctx.createLinearGradient(0, 700, 0, 850);
  fade.addColorStop(0, "rgba(7,16,31,0)");
  fade.addColorStop(1, "#07101f");
  ctx.fillStyle = fade;
  ctx.fillRect(0, 700, 1080, 650);
  text(card.rank, 540, 840, 56, "#f4b942", 700);
  text(card.score, 540, 980, 132, "#f1f5f9", 700);
  text(card.line, 540, 1045, 34, "#94a3b8", 500);
  text(card.stats.join("   "), 540, 1100, 34, "#94a3b8", 500);

  text(card.call, 80, 1230, 38, "#f1f5f9", 600, "left", 700);
  text("game.oiyo.net", 80, 1284, 32, "#38d9f5", 600, "left", 700);
  try {
    const m = generateQrMatrix(card.url);
    const size = 170, px = size / (m.length + 4);
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(830, 1140, size, size);
    ctx.fillStyle = "#000000";
    m.forEach((row, r) => row.forEach((on, c) => { if (on) ctx.fillRect(830 + (c + 2) * px, 1140 + (r + 2) * px, Math.ceil(px), Math.ceil(px)); }));
  } catch { /* 주소가 길면 그림만 */ }
  return canvas;
}
