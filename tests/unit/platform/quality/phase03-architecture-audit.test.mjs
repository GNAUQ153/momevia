import test from 'node:test';
import assert from 'node:assert/strict';
import { inspectSource, analyze, cyclicGroups, newViolations, runAudit, cycleViolations } from '../../../../scripts/quality/audit-architecture.mjs';

const row = (file, source) => inspectSource(source, file);

test('AST bỏ qua import trong comment và chuỗi, nhận re-export và dynamic import', () => {
  const result = row('src/a.mjs', `// import './ignored.mjs';
const text = "import './fake.mjs'";
import './b.mjs';
export { x } from './c.mjs';
export * from './d.mjs';
const load = () => import('./e.mjs');
const unknown = name => import(name);
const composed = () => import('./' + 'f.mjs');
const template = () => import(\`./\${'g.mjs'}\`);
`);
  assert.deepEqual(result.imports, [
    { specifier: './b.mjs', dynamic: false, line: 3 }, { specifier: './c.mjs', dynamic: false, line: 4 },
    { specifier: './d.mjs', dynamic: false, line: 5 }, { specifier: './e.mjs', dynamic: true, line: 6 },
    { specifier: './f.mjs', dynamic: true, line: 8 }, { specifier: './g.mjs', dynamic: true, line: 9 },
  ]);
  assert.equal(result.dynamicUnknown, 1);
});

test('Đếm nhánh riêng của hàm lồng, class và số dòng LF/CRLF nhất quán', () => {
  const source = 'class Example {\n  check(x) {\n    const inner = () => x ? 1 : 0;\n    if (x && inner()) return true;\n  }\n}\n';
  const a = row('src/a.mjs', source);
  assert.deepEqual(a, row('src/a.mjs', source.replaceAll('\n', '\r\n')));
  assert.equal(a.lines, 6);
  assert.equal(a.classes, 1);
  assert.deepEqual(a.functions.map(({name, decisions}) => [name, decisions]), [['check', 2], ['inner', 1]]);
});

test('Tìm vòng tĩnh, không coi dynamic import là cạnh tĩnh', () => {
  const result = analyze([
    row('src/a.mjs', "import './b.mjs';"), row('src/b.mjs', "export * from './a.mjs';"),
    row('src/c.mjs', "import('./a.mjs');"), row('src/d.mjs', "import('./d.mjs');"),
  ]);
  assert.deepEqual(result.cycles, [['src/a.mjs', 'src/b.mjs']]);
  assert.equal(result.staticEdges, 2);
  assert.equal(result.dynamicImports, 2);
  assert.deepEqual(cyclicGroups(new Map([['self', new Set(['self'])]])), [['self']]);
});

test('Ranh giới shared/infrastructure và browser bao gồm cả dynamic import literal', () => {
  const result = analyze([
    row('src/shared/a.mjs', "import '../modules/gifts/a.mjs';"),
    row('src/infrastructure/a.mjs', "import('../modules/gifts/a.mjs');"),
    row('src/modules/gifts/a.mjs', 'export const x = 1;'),
    row('web/js/a.js', "import('../../src/modules/gifts/a.mjs');"),
  ]);
  assert.equal(result.boundaries.length, 3);
  assert.equal(result.outsideScannedGraph.length, 0);
});

test('Baseline chỉ chặn cạnh vi phạm mới; cho phép xóa nợ cũ', () => {
  const baseline = { cycleEdges: ['old'], boundaries: ['old-boundary'] };
  assert.deepEqual(newViolations({ cycleEdges: [], boundaries: [] }, baseline), []);
  assert.deepEqual(newViolations({ cycleEdges: ['old','new'], boundaries: ['old-boundary','new-boundary'] }, baseline), ['cycleEdges: new','boundaries: new-boundary']);
});

test('Quét source dự án và bảo đảm báo cáo có dữ liệu hai tầng', () => {
  const report = runAudit();
  assert.deepEqual(report.scopes.map(scope => scope.scope), ['src/', 'web/js/']);
  assert(report.scopes.every(scope => scope.files > 0 && scope.lines > 0));
  assert(report.staticEdges > 0);
  assert(!report.largestFiles.some(file => file.file.startsWith('web/js/vendor/')));
});

test('Backend và shared chỉ dùng hợp đồng chung, kể cả import động và re-export', () => {
  const result = analyze([
    row('src/app.mjs', "import '../web/js/shared/art.js'; import('../web/js/features/page.js');"),
    row('web/js/shared/art.js', "export * from '../features/page.js';"),
    row('web/js/features/page.js', 'export const draw = 1;'),
  ]);
  assert.deepEqual(result.boundaries, [
    'src/app.mjs -> web/js/features/page.js',
    'web/js/shared/art.js -> web/js/features/page.js',
  ]);
});

test('Phát hiện vòng theo thư mục dù từng tệp không nằm trong vòng', () => {
  for (const scope of ['src/modules', 'web/js', 'web/js/features']) {
    const report = analyze([
      row(`${scope}/left/start.js`, "export * from '../right/end.js';"),
      row(`${scope}/left/end.js`, ''),
      row(`${scope}/right/start.js`, "import '../left/end.js'; import './end.js';"),
      row(`${scope}/right/end.js`, ''),
    ]);
    assert.deepEqual(report.cycles, []);
    assert.deepEqual(report.fileCyclesWithDynamic, []);
    const graph = report.directoryGraphs.find(graph => graph.scope === scope);
    assert.deepEqual(graph.static.cycles.map(cycle => cycle.groups), [[`${scope}/left`, `${scope}/right`]]);
    assert.deepEqual(graph.static.cycles[0].imports.map(edge => [edge.from, edge.to, edge.line]), [
      [`${scope}/left/start.js`, `${scope}/right/end.js`, 1],
      [`${scope}/right/start.js`, `${scope}/left/end.js`, 1],
    ]);
    assert(graph.static.dependencies.every(({ from, to }) => from !== to));
    assert(cycleViolations(report).some(message => message.includes(`${scope}/right/start.js:1`)));
    assert(cycleViolations(report).some(message => message.includes(`${scope}/left/start.js:1`)));
  }
});

test('Nhận cả import động có đích xác định, không gộp cạnh nội bộ thành vòng', () => {
  const report = analyze([
    row('web/js/ui/start.js', 'import(`../features/full/end.js?module`);'),
    row('web/js/ui/end.js', ''),
    row('web/js/features/full/start.js', "export * from '../../ui/end.js';"),
    row('web/js/features/full/end.js', "import('./start.js');"),
  ]);
  const top = report.directoryGraphs.find(graph => graph.scope === 'web/js');
  assert.equal(report.dynamicUnknown, 0);
  assert.deepEqual(top.static.cycles, []);
  assert.deepEqual(top.withDynamic.cycles.map(cycle => cycle.groups), [['web/js/features', 'web/js/ui']]);
  assert.equal(top.withDynamic.cycles[0].imports.length, 2);
  assert.deepEqual(report.fileCyclesWithDynamic, []);
  assert(cycleViolations(report).some(message => message.includes('web/js/ui/start.js:1 -> web/js/features/full/end.js (dynamic)')));
});

test('Không chuyển một vòng phụ thuộc xuống thư mục con khi tổ chức tệp', () => {
  const scope = 'web/js/shared/canvas';
  const report = analyze([
    row(`${scope}/registry.js`, "export * from './paint/palette.js';"),
    row(`${scope}/paint/material.js`, "import '../registry.js';"),
    row(`${scope}/paint/palette.js`, ''),
  ]);
  assert.deepEqual(report.fileCyclesWithDynamic, []);
  const graph = report.directoryGraphs.find(graph => graph.scope === scope);
  assert.equal(graph.withDynamic.cycles.length, 1);
  assert(cycleViolations(report).some(message => message.includes(
    `${scope}/paint/material.js:1 -> ${scope}/registry.js`,
  )));
});

test('Cạnh động mới trong một vòng cấp tệp vẫn bị chặn', () => {
  const report = analyze([
    row('src/modules/gifts/a.mjs', "import('./b.mjs');"),
    row('src/modules/gifts/b.mjs', "export * from './a.mjs';"),
  ]);
  assert.deepEqual(report.cycles, []);
  assert.deepEqual(cycleViolations(report), [
    'file cycle: src/modules/gifts/a.mjs:1 -> src/modules/gifts/b.mjs (dynamic)',
    'file cycle: src/modules/gifts/b.mjs:1 -> src/modules/gifts/a.mjs',
  ]);
});
