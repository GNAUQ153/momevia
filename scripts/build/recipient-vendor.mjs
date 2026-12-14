import { build } from 'esbuild';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import fs from 'node:fs';
const root = fileURLToPath(new URL('../../', import.meta.url));
function bundle(filename, contents) {
  return build({
    absWorkingDir: root, stdin: { contents, resolveDir: root },
    outfile: path.join(root, 'web/js/vendor', filename), bundle: true, minify: true, format: 'esm', target: 'es2022', legalComments: 'eof'
  });
}

await Promise.all([
  bundle('recipient-xlsx.mjs', "export { default } from 'read-excel-file'; export { zipSync } from 'fflate';"),
  bundle('recipient-xls.mjs', `
    import { set_cptable } from 'xlsx';
    import * as codepages from 'xlsx/dist/cpexcel.full.mjs';
    set_cptable(codepages);
    export { read, utils } from 'xlsx';
  `),
]);

for (const [filename, packages] of [
  ['RECIPIENT_XLSX_LICENSE.txt', ['read-excel-file', 'fflate']],
  ['RECIPIENT_XLS_LICENSE.txt', ['xlsx']],
]) {
  const licenses = packages.map(name => `${name}\n\n${fs.readFileSync(path.join(root, 'node_modules', name, 'LICENSE'), 'utf8')}`);
  fs.writeFileSync(path.join(root, 'web/js/vendor', filename), licenses.join('\n\n'));
}
