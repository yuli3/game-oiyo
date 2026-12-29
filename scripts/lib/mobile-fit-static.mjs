import ts from 'typescript';
import { readFile, access, mkdir, writeFile } from 'node:fs/promises';
import { dirname, relative, resolve } from 'node:path';

export function classRisk(classes, width, height) {
  const tokens = classes.split(/\s+/);
  const hidden = tokens.filter((t) => /^(sm|md|lg):hidden$/.test(t))
    .some((t) => width >= ({ sm: 640, md: 768, lg: 1024 })[t.split(':')[0]]);
  const dimensions = tokens.flatMap((t) => {
    const m = /^(min-)?(w|h|size)-(?:(\d+(?:\.\d+)?)|\[(\d+)px\])$/.exec(t);
    return m ? [{ minimum: !!m[1], axis: m[2], px: m[4] ? Number(m[4]) : Number(m[3]) * 4 }] : [];
  });
  return { hidden, small: dimensions.some((d) => !d.minimum && d.px < 44),
    wide: dimensions.some((d) => (d.axis === 'w' || d.axis === 'size') && d.px > width),
    tall: dimensions.some((d) => (d.axis === 'h' || d.axis === 'size') && d.px > height) };
}

export function inspectTsx(text, file) {
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const risks = [];
  const classesOf = (attributes) => {
    const attr = attributes.properties.find((p) => ts.isJsxAttribute(p) && p.name.getText(source) === 'className');
    if (!attr?.initializer) return '';
    const init = attr.initializer;
    if (ts.isStringLiteral(init)) return init.text;
    if (ts.isJsxExpression(init) && init.expression) {
      const e = init.expression;
      if (ts.isStringLiteral(e) || ts.isNoSubstitutionTemplateLiteral(e)) return e.text;
      if (ts.isTemplateExpression(e)) return [e.head.text, ...e.templateSpans.map((s) => s.literal.text)].join(' ');
    }
    return '';
  };
  function visit(node, ancestors = []) {
    if (ts.isJsxElement(node) || ts.isJsxSelfClosingElement(node)) {
      const opening = ts.isJsxElement(node) ? node.openingElement : node;
      const tag = opening.tagName.getText(source), classes = classesOf(opening.attributes);
      const names = opening.attributes.properties.filter(ts.isJsxAttribute).map((p) => p.name.getText(source));
      const control = /^(button|input|select)$/.test(tag) || names.some((n) => /^on(?:Click|TouchStart|PointerDown|MouseDown|Move)$/.test(n));
      const line = source.getLineAndCharacterOfPosition(opening.getStart(source)).line + 1;
      if (control || /(?:^|\s)(?:min-)?(?:w|h|size)-(?:\d|\[\d)/.test(classes)) risks.push({ file, line, tag, control, classes, ancestors });
      if (ts.isJsxElement(node)) for (const child of node.children) visit(child, [...ancestors, classes]);
      return;
    }
    ts.forEachChild(node, (child) => visit(child, ancestors));
  }
  visit(source);
  return risks;
}

async function localDependency(from, spec) {
  if (!spec.startsWith('.')) return null;
  const path = resolve(dirname(from), spec);
  if (!path.includes('/src/components/games/')) return null;
  for (const suffix of ['', '.tsx', '.astro', '/index.tsx']) {
    try { await access(path + suffix); return path + suffix; } catch { /* Imports without extensions are normal in Astro. */ }
  }
  return null;
}
export async function staticAudit(root, entries, viewports, out, reason, readSource = (path) => readFile(path, 'utf8')) {
  const rows = [];
  for (const entry of entries) {
    const route = resolve(root, `src/pages/[...lang]/${entry.slug}.astro`);
    const seen = new Set();
    const evidence = [];
    let routeText = '';
    try { routeText = await readSource(route); } catch { /* A missing route must remain visible in the table. */ }
    async function visit(path) {
      if (seen.has(path)) return;
      seen.add(path);
      const text = await readSource(path);
      if (path.endsWith('.tsx')) evidence.push(...inspectTsx(text, relative(root, path)));
      for (const m of text.matchAll(/import\s+(?:[\s\S]*?\s+from\s+)?["']([^"']+)["'];/g)) {
        const dependency = await localDependency(path, m[1]);
        if (dependency) await visit(dependency);
      }
    }
    if (routeText) await visit(route);
    for (const [width, height] of viewports) {
      const signals = [];
      for (const item of evidence) {
        const own = classRisk(item.classes, width, height);
        const hidden = item.control && [item.classes, ...item.ancestors].some((c) => classRisk(c, width, height).hidden);
        if (hidden || (item.control && own.small) || own.wide || own.tall) signals.push({ file: item.file, line: item.line, tag: item.tag, hidden, small: item.control && own.small, wide: own.wide, tall: own.tall });
      }
      rows.push({ ...entry, size: `${width}x${height}`, routeFound: !!routeText,
        quickPlay: routeText.includes('UnityMainShell'), inspectedFiles: seen.size,
        hidden: signals.filter((s) => s.hidden).length, small: signals.filter((s) => s.small).length,
        wide: signals.filter((s) => s.wide).length, tall: signals.filter((s) => s.tall).length,
        signals, measured: false });
    }
  }
  await mkdir(out, { recursive: true });
  await writeFile(resolve(out, 'results.json'), JSON.stringify({ mode: 'static', reason, viewports, rows }, null, 2) + '\n');
  const lines = ['# 전 게임 정적 검사', '', `브라우저 검사 못 함: ${reason}`, '',
    '각 칸: 가로 크기 위험 / 화면 높이 초과 위험 / 화면 폭 때문에 숨는 조작 / 명시된 44px 미만 영역.',
    '정적 위험 신호 수이며 실측값이 아니에요. 첫 화면 아래 단추·실제 가림·페이지 가로 넘침은 모두 미관측이에요.',
    '조건부 화면도 포함해요. 부모 크기·상속·공용 Button·캔버스 내부·CSS 변수는 확정할 수 없어요. 0도 통과를 뜻하지 않아요.',
    '본편+빠른 플레이 행의 React 신호는 빠른 플레이 코드에서 찾았어요. 기존 본편 빌드 파일은 읽거나 고치지 않았어요.', '',
    '| 게임 | 종류 | 검사 파일 | 수정 제외 | 화면 경로 | ' + viewports.map(([w, h]) => `${w}×${h}`).join(' | ') + ' |',
    '|---|---|---|---|---|' + viewports.map(() => '---').join('|') + '|'];
  for (const entry of entries) {
    const set = rows.filter((r) => r.slug === entry.slug), first = set[0];
    lines.push(`| ${entry.slug} | ${entry.kind} | ${first.inspectedFiles} | ${entry.excluded ? '제외' : ''} | ${!first.routeFound ? '경로 없음' : first.quickPlay ? '본편+빠른 플레이' : '웹'} | ` + set.map((r) => `${r.wide} / ${r.tall} / ${r.hidden} / ${r.small}`).join(' | ') + ' |');
  }
  await writeFile(resolve(out, 'table.md'), lines.join('\n') + '\n');
  console.log(`${entries.length}개 목록, ${rows.length}개 크기별 정적 검사 → ${relative(root, out)}`);
}
