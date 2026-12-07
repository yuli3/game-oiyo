import { ISLAND_RADIUS, sampleTerrainHeight, type DecorationType, type IsleActionResult, type IsleTool, type MallowIsleSave } from "./mallow-isle";

/**
 * Keyboard and screen-reader grid over the island (2026-12-07, indie bar 11). The 3D island stays the main
 * view; a visually hidden role="grid" of 13 x 13 cells, 2 m apart, lies over it. Arrow keys move the focused
 * cell, Enter or Space uses the selected tool there, and letter keys pick a tool and use it in one press.
 * Every press goes through applyIsleTool, the same rule the pointer and the goal bot use.
 */

export const ISLE_GRID_SIZE = 13;
export const ISLE_GRID_STEP = 2;
const MID = (ISLE_GRID_SIZE - 1) / 2;

export interface IsleCell {
  row: number;
  col: number;
}

/** The island point under a cell's centre: x grows with the column, z with the row. */
export function isleCellWorld(row: number, col: number): [number, number] {
  return [(col - MID) * ISLE_GRID_STEP, (row - MID) * ISLE_GRID_STEP];
}

export const ISLE_GRID_START: IsleCell = { row: MID, col: MID };

export type IsleGridCommand =
  | { type: "move"; row: number; col: number }
  /** tool null means "use the tool already selected". */
  | { type: "apply"; tool: IsleTool | null };

const TOOL_KEYS: Record<string, IsleTool> = {
  "+": "raise", "=": "raise", r: "raise",
  "-": "lower", "_": "lower", l: "lower",
  t: "tree", f: "flowers", b: "bench",
  e: "erase", Delete: "erase", Backspace: "erase",
};

/** What a key does on the focused cell, or null when the grid ignores it. */
export function isleGridKey(key: string, cell: IsleCell): IsleGridCommand | null {
  const last = ISLE_GRID_SIZE - 1;
  const clamp = (n: number) => Math.max(0, Math.min(last, n));
  switch (key) {
    case "ArrowUp": return { type: "move", row: clamp(cell.row - 1), col: cell.col };
    case "ArrowDown": return { type: "move", row: clamp(cell.row + 1), col: cell.col };
    case "ArrowLeft": return { type: "move", row: cell.row, col: clamp(cell.col - 1) };
    case "ArrowRight": return { type: "move", row: cell.row, col: clamp(cell.col + 1) };
    case "Home": return { type: "move", row: cell.row, col: 0 };
    case "End": return { type: "move", row: cell.row, col: last };
    case "Enter":
    case " ": return { type: "apply", tool: null };
    default: {
      const tool = TOOL_KEYS[key] ?? TOOL_KEYS[key.toLowerCase()];
      return tool ? { type: "apply", tool } : null;
    }
  }
}

export type IsleTerrain = "sea" | "sand" | "grass" | "hill";

export interface IsleCellInfo {
  height: number;
  terrain: IsleTerrain;
  /** The decoration the tidy tool would remove here (within 1.15 m), if any. */
  object: DecorationType | null;
}

export function isleCellInfo(save: Pick<MallowIsleSave, "heights" | "decorations">, row: number, col: number): IsleCellInfo {
  const [x, z] = isleCellWorld(row, col);
  const height = Math.hypot(x, z) > ISLAND_RADIUS ? 0 : sampleTerrainHeight(save.heights, x, z);
  const terrain: IsleTerrain = Math.hypot(x, z) > ISLAND_RADIUS || height < 0.1 ? "sea" : height < 0.55 ? "sand" : height < 2.2 ? "grass" : "hill";
  let object: DecorationType | null = null;
  let nearest = 1.15;
  for (const item of save.decorations) {
    const d = Math.hypot(item.x - x, item.z - z);
    if (d < nearest) {
      nearest = d;
      object = item.type;
    }
  }
  return { height: Math.max(0, height), terrain, object };
}

interface GridWords {
  label: string;
  hint: string;
  cell: (row: number, col: number) => string;
  height: (h: string) => string;
  terrain: Record<IsleTerrain, string>;
  object: Record<DecorationType, string>;
  empty: string;
  pickTool: string;
  nothing: string;
}

const GRID_WORDS: Record<string, GridWords> = {
  ko: {
    label: "섬 지도",
    hint: "방향키로 칸을 옮기고 Enter나 Space로 고른 도구를 써요. +는 올리기, -는 내리기, T는 나무, F는 꽃, B는 벤치, Delete는 정리예요.",
    cell: (r, c) => `${r}행 ${c}열`,
    height: (h) => `높이 ${h}`,
    terrain: { sea: "바다", sand: "모래", grass: "풀밭", hill: "언덕" },
    object: { tree: "나무", flowers: "꽃", bench: "벤치" },
    empty: "빈 땅",
    pickTool: "먼저 도구를 골라 주세요. +, -, T, F, B, Delete 키로도 고를 수 있어요.",
    nothing: "여기엔 정리할 장식이 없어요",
  },
  en: {
    label: "Island map",
    hint: "Arrow keys move the cell; Enter or Space uses the selected tool. + raises, - lowers, T tree, F flowers, B bench, Delete tidies.",
    cell: (r, c) => `Row ${r}, column ${c}`,
    height: (h) => `height ${h}`,
    terrain: { sea: "sea", sand: "sand", grass: "grass", hill: "hill" },
    object: { tree: "tree", flowers: "flowers", bench: "bench" },
    empty: "empty",
    pickTool: "Pick a tool first. You can also press +, -, T, F, B or Delete.",
    nothing: "Nothing to tidy here",
  },
  ja: {
    label: "島の地図",
    hint: "矢印キーでマスを移動し、EnterかSpaceで選んだ道具を使います。+で上げる、-で下げる、Tで木、Fで花、Bでベンチ、Deleteで片づけ。",
    cell: (r, c) => `${r}行${c}列`,
    height: (h) => `高さ ${h}`,
    terrain: { sea: "海", sand: "砂浜", grass: "草地", hill: "丘" },
    object: { tree: "木", flowers: "花", bench: "ベンチ" },
    empty: "何もない",
    pickTool: "先に道具を選んでください。+、-、T、F、B、Deleteキーでも選べます。",
    nothing: "ここには片づける飾りがありません",
  },
  zh: {
    label: "海岛地图",
    hint: "方向键移动格子，Enter或空格使用所选工具。+抬高，-降低，T种树，F种花，B放长椅，Delete整理。",
    cell: (r, c) => `第${r}行第${c}列`,
    height: (h) => `高度 ${h}`,
    terrain: { sea: "海", sand: "沙滩", grass: "草地", hill: "山丘" },
    object: { tree: "树", flowers: "花", bench: "长椅" },
    empty: "空地",
    pickTool: "请先选择工具，也可以按 +、-、T、F、B 或 Delete。",
    nothing: "这里没有可整理的装饰",
  },
  fr: {
    label: "Carte de l'île",
    hint: "Les flèches déplacent la case ; Entrée ou Espace utilise l'outil choisi. + monte, - baisse, T arbre, F fleurs, B banc, Suppr range.",
    cell: (r, c) => `Ligne ${r}, colonne ${c}`,
    height: (h) => `hauteur ${h}`,
    terrain: { sea: "mer", sand: "sable", grass: "herbe", hill: "colline" },
    object: { tree: "arbre", flowers: "fleurs", bench: "banc" },
    empty: "vide",
    pickTool: "Choisissez d'abord un outil. Vous pouvez aussi appuyer sur +, -, T, F, B ou Suppr.",
    nothing: "Rien à ranger ici",
  },
  es: {
    label: "Mapa de la isla",
    hint: "Las flechas mueven la casilla; Intro o Espacio usa la herramienta elegida. + eleva, - baja, T árbol, F flores, B banco, Supr ordena.",
    cell: (r, c) => `Fila ${r}, columna ${c}`,
    height: (h) => `altura ${h}`,
    terrain: { sea: "mar", sand: "arena", grass: "hierba", hill: "colina" },
    object: { tree: "árbol", flowers: "flores", bench: "banco" },
    empty: "vacío",
    pickTool: "Elige primero una herramienta. También puedes pulsar +, -, T, F, B o Supr.",
    nothing: "Aquí no hay nada que ordenar",
  },
};

export function isleGridText(locale: string): GridWords {
  return GRID_WORDS[locale] ?? GRID_WORDS.en;
}

/** "Row 7, column 7: grass, height 1.9, tree" in the player's language. Rows and columns count from 1. */
export function isleCellLabel(locale: string, save: Pick<MallowIsleSave, "heights" | "decorations">, row: number, col: number): string {
  const words = isleGridText(locale);
  const info = isleCellInfo(save, row, col);
  const parts = [words.terrain[info.terrain]];
  if (info.terrain !== "sea") parts.push(words.height(info.height.toFixed(1)));
  parts.push(info.object ? words.object[info.object] : words.empty);
  return `${words.cell(row + 1, col + 1)}: ${parts.join(", ")}`;
}

export type IsleGridAct = (tool: IsleTool, x: number, z: number) => { result: IsleActionResult; save: MallowIsleSave } | null;

export type IsleGridPress =
  | { handled: false }
  | { handled: true; move: IsleCell; announce?: undefined }
  | { handled: true; move?: undefined; announce: string | null };

/**
 * One key on the focused cell, as the hidden grid runs it: a move returns the new cell; an action runs `act`
 * (applyIsleTool in the scene) on the cell's island point and returns the line the aria-live region reads,
 * e.g. "The island feels softer. Row 7, column 7: grass, height 2.1, empty".
 */
export function pressIsleGrid(
  key: string,
  cell: IsleCell,
  selected: IsleTool | null,
  act: IsleGridAct,
  locale: string,
  resultText: (result: IsleActionResult) => string,
): IsleGridPress {
  const command = isleGridKey(key, cell);
  if (!command) return { handled: false };
  if (command.type === "move") return { handled: true, move: { row: command.row, col: command.col } };
  const words = isleGridText(locale);
  const use = command.tool ?? selected;
  if (!use) return { handled: true, announce: words.pickTool };
  const [x, z] = isleCellWorld(cell.row, cell.col);
  const outcome = act(use, x, z);
  if (!outcome) return { handled: true, announce: null };
  const text = outcome.result === "none" ? words.nothing : resultText(outcome.result);
  return { handled: true, announce: `${text}. ${isleCellLabel(locale, outcome.save, cell.row, cell.col)}` };
}
