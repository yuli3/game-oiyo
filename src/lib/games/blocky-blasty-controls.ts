import type { Locale } from "../i18n";
import { BB_COPY } from "./blocky-blasty-copy";
import { BBJ_COPY } from "./blocky-blasty-journey-copy";

export async function saveBBScoreCard(
  locale: Locale,
  score: number,
  lines: number,
  seed: string,
): Promise<void> {
  const t = BB_COPY[locale],
    j = BBJ_COPY[locale];
  const canvas = document.createElement("canvas");
  canvas.width = 1200;
  canvas.height = 630;
  const c = canvas.getContext("2d");
  if (!c) return;
  c.fillStyle = "#f4f6ef";
  c.fillRect(0, 0, 1200, 630);
  c.strokeStyle = "#73964f";
  c.lineWidth = 6;
  c.strokeRect(24, 24, 1152, 582);
  c.fillStyle = "#263d24";
  c.font = "bold 38px system-ui";
  c.fillText(t.name, 64, 102);
  c.font = "bold 128px system-ui";
  c.fillText(score.toLocaleString(locale), 64, 275);
  c.font = "30px system-ui";
  c.fillText(`${t.score} · ${t.lines} ${lines}`, 70, 330);
  c.font = "24px system-ui";
  c.fillText(`${t.seed} ${seed}`, 70, 388);
  c.fillStyle = "#527ac8";
  for (let y = 0; y < 5; y++)
    for (let x = 0; x < 5; x++)
      if ((x + y) % 3 !== 0) c.fillRect(870 + x * 43, 163 + y * 43, 37, 37);
  c.fillStyle = "#263d24";
  c.font = "26px system-ui";
  c.fillText(t.share, 70, 482);
  c.font = "22px system-ui";
  c.fillText("game.oiyo.net · OIYO", 70, 542);
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, "image/png"),
  );
  if (!blob) return;
  const url = URL.createObjectURL(blob),
    a = document.createElement("a");
  a.href = url;
  a.download = `blocky-blasty-${seed}-${score}.png`;
  a.ariaLabel = j.card;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
