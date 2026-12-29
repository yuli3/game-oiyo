/** 지도 글자표가 서로 겹치지 않게 자리를 정한다. 캔버스와 무관한 순수 계산이다. */

export interface Rect {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

export interface LabelRequest {
  readonly id: string;
  /** 가리키는 점의 좌표와 반지름(px). */
  readonly x: number;
  readonly y: number;
  readonly r: number;
  readonly w: number;
  readonly h: number;
  /** 자리가 없어도 반드시 그린다. */
  readonly required?: boolean;
}

export function rectsOverlap(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
}

function overlapArea(a: Rect, b: Rect): number {
  const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
  const h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
  return w > 0 && h > 0 ? w * h : 0;
}

function candidates(q: LabelRequest, gap: number): Rect[] {
  const d = q.r + gap;
  const { x, y, w, h } = q;
  const near: Rect[] = [
    { x: x + d, y: y - h / 2, w, h },
    { x: x - d - w, y: y - h / 2, w, h },
    { x: x - w / 2, y: y - d - h, w, h },
    { x: x - w / 2, y: y + d, w, h },
    { x: x + d * 0.7, y: y - d * 0.7 - h, w, h },
    { x: x + d * 0.7, y: y + d * 0.7, w, h },
    { x: x - d * 0.7 - w, y: y - d * 0.7 - h, w, h },
    { x: x - d * 0.7 - w, y: y + d * 0.7, w, h },
  ];
  if (!q.required) return near;
  // 꼭 보여야 하는 글자표는 조금 더 떨어진 자리까지 찾는다.
  const far: Rect[] = [];
  for (const k of [2.2, 3.6, 5]) {
    const dy = h * k;
    for (const sy of [-1, 1]) {
      far.push({ x: x + d, y: y + sy * dy - h / 2, w, h });
      far.push({ x: x - w / 2, y: y + sy * dy - h / 2, w, h });
      far.push({ x: x - d - w, y: y + sy * dy - h / 2, w, h });
    }
  }
  return [...near, ...far];
}

/**
 * 앞에 온 요청일수록 먼저 자리를 잡는다. 빈자리가 없으면 그 글자표는 빼고(점은 남는다),
 * `required`인 것은 겹치는 넓이가 가장 작은 자리에 둔다.
 */
export function layoutLabels(
  requests: readonly LabelRequest[],
  area: Rect,
  obstacles: readonly Rect[],
  gap: number,
): Map<string, Rect> {
  const placed = new Map<string, Rect>();
  const taken: Rect[] = [...obstacles];
  for (const q of requests) {
    let best: Rect | null = null;
    let bestCost = Infinity;
    for (const c of candidates(q, gap)) {
      const inside =
        c.x >= area.x && c.y >= area.y && c.x + c.w <= area.x + area.w && c.y + c.h <= area.y + area.h;
      if (!inside) continue;
      const cost = taken.reduce((sum, t) => sum + overlapArea(c, t), 0);
      if (cost < bestCost) {
        best = c;
        bestCost = cost;
        if (cost === 0) break;
      }
    }
    if (!best || (bestCost > 0 && !q.required)) continue;
    placed.set(q.id, best);
    taken.push(best);
  }
  return placed;
}
