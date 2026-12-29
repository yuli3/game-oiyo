import { readFileSync } from "node:fs";
import { expect, it } from "vitest";

it("uses the packaged Rust engine to sculpt, select and submerge an island", () => {
  const page = readFileSync("public/assets/sprites/terra/play.html", "utf8");
  const encoded = page.match(/atob\('([^']+)'\)/)?.[1];
  if (!encoded) throw Error("Missing TERRA engine");
  const wasm = new WebAssembly.Module(Uint8Array.from(Buffer.from(encoded, "base64")));
  const engine = new WebAssembly.Instance(wasm).exports as {
    memory: WebAssembly.Memory;
    ptr(): number;
    init(): void;
    sculpt(...args: number[]): void;
    select(...args: number[]): number;
  };
  engine.init();
  const terrain = new Uint8Array(engine.memory.buffer, engine.ptr(), 1536 * 768);
  terrain.fill(100);
  const center = 384 * 1536 + 768;
  expect(engine.select(center, 120, 1)).toBe(0);
  expect(engine.select(terrain.length, 120, 1)).toBe(0);
  engine.sculpt(0, 0, 1, 0.1, 400, 120);
  expect(terrain[center]).toBe(254);
  expect(terrain[0]).toBe(100);
  expect(engine.select(center, 120, 1)).toBeGreaterThan(1);
  engine.sculpt(0, 0, 1, 0.1, -400, 120);
  expect(terrain[center]).toBe(1);
  expect(engine.select(center, 120, 1)).toBe(0);
});

// The iframe is a standalone page, so exercise its own dictionary and handlers rather than the React shell alone.
import { createContext, runInContext } from "node:vm";
import ts from "typescript";
import { describe } from "vitest";
import { locales } from "../i18n";

const page = readFileSync("public/assets/sprites/terra/play.html", "utf8");
const dictionary = readFileSync("public/assets/sprites/terra/i18n.js", "utf8");
const runtime = page.split("<script>")[1].split("</script>")[0];
type CopyApi = {
  messages: Record<string, Record<string, string>>;
  resolveLocale(value: unknown): string;
  create(value: string): { locale: string; t(key: string, values?: Record<string, number>): string };
};
function copyApi() {
  const context = createContext({});
  runInContext(dictionary, context);
  return context.TerraI18n as CopyApi;
}

it("provides every static and live UI message in all six languages", () => {
  const api = copyApi();
  const used = new Set([...page.matchAll(/data-i18n(?:-title|-aria-label)?="([^"]+)"/g)].map(m => m[1]));
  const source = ts.createSourceFile("terra.js", runtime, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
  const unlocalized: string[] = [];
  function visit(node: ts.Node) {
    if (ts.isCallExpression(node) && node.expression.getText(source) === "tr" && ts.isStringLiteral(node.arguments[0])) {
      used.add(node.arguments[0].text);
    }
    if (ts.isStringLiteral(node) && /[가-힣]/u.test(node.text)) {
      const parent = node.parent;
      if (!ts.isCallExpression(parent) || parent.expression.getText(source) !== "tr") unlocalized.push(node.text);
    }
    ts.forEachChild(node, visit);
  }
  visit(source);
  expect(unlocalized).toEqual([]);
  expect(used.size).toBeGreaterThan(100);
  for (const locale of locales) {
    const messages = api.messages[locale];
    expect(Object.keys(messages).sort()).toEqual(Object.keys(api.messages.ko).sort());
    for (const key of used) {
      expect(messages[key], `${locale}: ${key}`).toBeTruthy();
      if (locale !== "ko") expect(messages[key]).not.toMatch(/[가-힣]/u);
      const placeholders = (text: string) => [...text.matchAll(/\{\w+\}/g)].map(m => m[0]).sort();
      expect(placeholders(messages[key])).toEqual(placeholders(api.messages.ko[key]));
    }
  }
});

it("uses a safe locale fallback and passes the selected language into the iframe", () => {
  const api = copyApi();
  for (const value of [undefined, null, "de", "__proto__", "constructor"]) expect(api.resolveLocale(value)).toBe("ko");
  for (const locale of locales) expect(api.create(locale).locale).toBe(locale);
  const shell = readFileSync("src/components/games/Terra.tsx", "utf8");
  expect(shell).toContain("play.html?lang=${locale}");
  expect(shell).not.toMatch(/Play in Korean|韓国語でプレイ|用韩语游玩|Jouer en coréen|Jugar en coreano/);
});

function gameUi(locale: string) {
  const nodes = new Map<string, UiNode>();
  class UiNode {
    textContent = "";
    innerHTML = "";
    value = "10";
    style: Record<string, string> = {};
    dataset: Record<string, string> = {};
    children: UiNode[] = [];
    firstChild = { style: {} };
    attributes: Record<string, unknown> = {};
    classList = { add() {}, remove() {}, toggle() {} };
    private nodeId = "";
    get id() { return this.nodeId; }
    set id(value: string) { this.nodeId = value; nodes.set(value, this); }
    setAttribute(key: string, value: unknown) { this.attributes[key] = value; }
    removeAttribute(key: string) { delete this.attributes[key]; }
    append(node: UiNode) { this.children.push(node); }
    showModal() {}
  }
  const get = (id: string) => {
    if (!nodes.has(id)) nodes.set(id, new UiNode());
    return nodes.get(id)!;
  };
  const canonical = { href: "" };
  const document = {
    title: "", documentElement: { lang: "" },
    querySelector: () => canonical,
    querySelectorAll: (selector: string) => selector === "#tools button" ? get("tools").children : [],
    getElementById: get,
    createElement: () => new UiNode(),
    addEventListener() {},
  };
  const context = createContext({
    document, location: { search: `?lang=${locale}` }, URLSearchParams,
    matchMedia: () => ({ matches: true }), navigator: { maxTouchPoints: 1 },
    setTimeout: () => 1, clearTimeout() {},
  });
  runInContext(dictionary, context);
  runInContext(runtime.slice(0, runtime.lastIndexOf("start().catch")), context);
  runInContext("draw=()=>{};controls();", context);
  return { context, nodes, document, canonical, api: (context.TerraI18n as CopyApi).create(locale) };
}

describe.each(locales)("TERRA %s", (locale) => {
  it("renders localized tools, mobile labels, help and forest completion without changing its target", () => {
    const { context, nodes, document, canonical, api } = gameUi(locale);
    expect(document.documentElement.lang).toBe(locale);
    expect(document.title).toBe(`TERRA · ${api.t("행성 조형실")}`);
    expect(canonical.href).toBe(`https://game.oiyo.net/${locale}/terra/`);
    expect(nodes.get("b0")!.attributes["aria-label"]).toBe(api.t("회전"));
    expect(nodes.get("b5")!.dataset.short).toBe(api.t("평지"));
    expect(nodes.get("b12")!.dataset.short).toBe(api.t("운석"));
    expect(nodes.get("guide")!.textContent).toBe(api.t("첫 숲 만들기　·　건조지로 이동 →"));
    runInContext("help()", context);
    expect(nodes.get("modal")!.innerHTML).toContain(api.t("help"));
    expect(nodes.get("modal")!.children.at(-1)!.textContent).toBe(api.t("닫기"));
    runInContext(`
      map=new Uint8Array(N).fill(150);
      life=new Uint8Array(CN*4);climate=new Uint8Array(CN*4).fill(200);
      probe=[0,0,1];
      for(let i=0;i<40;i++){life[i*4+3]=2;life[i*4+1]=200}
      report();
    `, context);
    expect(nodes.get("missionText")!.textContent).toBe(api.t("✓ 숲 복원 달성"));
    expect(nodes.get("progress")!.textContent).toBe("40 / 40");
    expect(nodes.get("msg")!.textContent).toBe(api.t("✦ 녹화 성공 · 마른 땅에 숲이 자랐습니다"));
    expect(nodes.get("localRead")!.textContent).toContain(api.t("localMetrics", { rain: 78, soil: 0, veg: 0 }));
    if (locale !== "ko") {
      for (const node of nodes.values()) {
        expect(node.textContent).not.toMatch(/[가-힣]/u);
        expect(node.innerHTML).not.toMatch(/[가-힣]/u);
      }
    }
  });
});
