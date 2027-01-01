import fs from 'node:fs';
import path from 'node:path';
import ts from 'typescript';

const root = path.resolve(import.meta.dirname, '..');
const pages = path.join(root, 'src/pages/[...lang]');
const out = path.join(root, 'docs/reviews/resume-audit');
const excluded = new Set(['star-fleet', 'orbit-fleet', 'isometric-city', 'quake-wave-sim']);
const fixed = new Set(['tents-and-trees', 'aim-trainer', 'minesweeper', 'typing-defense', 'speed-skate']);
const read = p => fs.readFileSync(p, 'utf8');
const exists = p => fs.existsSync(p);
function resolveImport(from, spec) {
  if (!spec.startsWith('.')) return null;
  const base = path.resolve(path.dirname(from), spec);
  return ['', '.tsx', '.ts', '.astro', '/index.ts'].map(e => base + e).find(p => exists(p) && fs.statSync(p).isFile());
}
function imports(p, text) {
  return [...text.matchAll(/(?:from\s*|import\s*)['"]([^'"]+)['"]/g)]
    .map(m => resolveImport(p, m[1])).filter(Boolean);
}
function sources(start) {
  const found = new Set();
  const visit = p => {
    if (found.has(p) || !p.includes('/games/')) return;
    found.add(p);
    for (const q of imports(p, read(p))) visit(q);
  };
  start.forEach(visit);
  return [...found];
}
function dualHandlers(p) {
  if (!p.endsWith('.tsx')) return [];
  const src = ts.createSourceFile(p, read(p), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const rows = [];
  function visit(n) {
    if (ts.isJsxOpeningElement(n) || ts.isJsxSelfClosingElement(n)) {
      const names = n.attributes.properties.map(a => a.name?.getText(src));
      if (names.includes('onClick') && names.includes('onPointerDown')) {
        rows.push(`${path.relative(root, p)}:${src.getLineAndCharacterOfPosition(n.getStart()).line + 1}`);
      }
    }
    ts.forEachChild(n, visit);
  }
  visit(src);
  return rows;
}
const rows = [];
for (const name of fs.readdirSync(pages).filter(n => n.endsWith('.astro')).sort()) {
  const p = path.join(pages, name), route = read(p), slug = name.slice(0, -6);
  const entry = imports(p, route).filter(q => q.includes('/components/games/') && q.endsWith('.tsx'));
  if (!entry.length) continue;
  const deps = sources(entry);
  const stageFiles = deps.filter(q => /(?:StageBar|ScoreStages|loadClearedStages|STAGE_COUNT|LEVEL_COUNT|WAVE_COUNT|AIM_COURSE)/.test(read(q)) && q.includes('/components/'));
  const stage = stageFiles.length > 0 || /단계|스테이지|웨이브/.test(route);
  const writes = deps.filter(q => /(?:store\w*Save\(|saveGameSave\(|writeRun\(|save\w*(?:State|Game)\(|localStorage\.setItem)/.test(read(q)));
  const loads = deps.filter(q => /(?:load\w*Save\(|loadGameSave\(|readRun\(|localStorage\.getItem)/.test(read(q)));
  const dual = deps.flatMap(dualHandlers);
  rows.push({ slug, stage, excluded: excluded.has(slug), selected: fixed.has(slug),
    entry: entry.map(q => path.relative(root, q)),
    stageEvidence: stageFiles.map(q => path.relative(root, q)),
    saveEvidence: writes.map(q => path.relative(root, q)), loadEvidence: loads.map(q => path.relative(root, q)),
    dualHandlers: dual,
    unity: route.includes('<UnityMainShell'),
  });
}
fs.mkdirSync(out, { recursive: true });
fs.writeFileSync(path.join(out, 'inventory.json'), JSON.stringify(rows, null, 2) + '\n');
const lines = ['# 단계 게임 코드 점검표', '',
  '실행: `node scripts/audit-resume.mjs`. 모든 React 게임 route를 훑고 단계 UI·상수 또는 쪽의 단계 문구가 있으면 포함해요. 빠진 후보를 숨기지 않도록 전체 route 판정은 `inventory.json`에 남겨요.', '',
  '이 표는 소스 검사예요. 저장 함수가 있어도 진행 판을 전부 복원한다는 뜻은 아니에요. 설정·완료 단계만 저장할 수도 있어요. 실기기 새로고침·탭 결과는 모두 **못 돌림**이에요. 같은 JSX 요소에 두 핸들러가 있는 곳은 수동 확인 후보이며, 서로 다른 요소의 클릭은 중복으로 세지 않아요. canvas의 addEventListener도 원본을 읽어야 해요.', '',
  '|게임|저장·읽기 코드|같은 요소의 pointerdown+click 후보|실행 검증|범위|', '|---|---|---|---|---|'];
for (const r of rows.filter(r => r.stage || r.excluded)) {
  const save = r.saveEvidence.length && r.loadEvidence.length ? '양쪽 있음 (내용 확인 필요)' : '진행 판 저장·읽기 연결 확인 필요';
  lines.push(`|${r.slug}|${save}|${r.dualHandlers.length ? r.dualHandlers.map(p => '`' + p + '`').join('<br>') : '같은 JSX 요소 없음'}|못 돌림|${r.excluded ? '작업 제외' : r.selected ? '방문 상위 5개 · 집중 검사' : '표만 작성'}${r.unity ? ' · Unity 본편은 읽기만/웹 빠른 놀이 구분' : ''}|`);
}
fs.writeFileSync(path.join(out, 'inventory.md'), lines.join('\n') + '\n');
console.log(`${rows.length}개 route, 단계 후보 ${rows.filter(r => r.stage).length}개`);
