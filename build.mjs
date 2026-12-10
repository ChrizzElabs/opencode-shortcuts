import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';

// Sources are already CommonJS/Solid primitives (no JSX). Like the existing
// bridge build, bundle local modules only; no toolchain download is necessary.
const sources = ['gui-source.cjs', 'language.cjs', 'shortcut-logic.cjs', 'layout-logic.cjs', 'layout-controller.cjs', 'goal-controller.cjs', 'native-goal-ui.cjs'];
const externals = new Set(['@opencode/plugin/gui', 'effect', 'solid-js', 'solid-js/web']);
const modules = [];
for (const name of sources) {
  let text = await readFile(new URL(name, import.meta.url), 'utf8');
  for (const match of text.matchAll(/require\(["']([^"']+)["']\)/g)) {
    if (sources.some((source) => match[1] === `./${source}`)) continue;
    if (!externals.has(match[1])) throw Error(`Unsupported external: ${match[1]}`);
  }
  for (const source of sources) text = text.replaceAll(`require("./${source}")`, `load("${source}")`);
  modules.push(`${JSON.stringify(name)}:(module,exports,load)=>{\n${text}\n}`);
}
const bundle = `'use strict';\nconst modules={${modules.join(',\n')}};\nconst cache=Object.create(null);\nfunction load(name){if(cache[name])return cache[name].exports;const module={exports:{}};cache[name]=module;modules[name](module,module.exports,load);return module.exports;}\nmodule.exports=load('gui-source.cjs');\n`;
await mkdir(new URL('dist/', import.meta.url), { recursive: true });
await writeFile(new URL('dist/gui-experimental.cjs', import.meta.url), bundle);
const manifest = { schema: 1, plugin: 'opencode-shortcuts', files: [] };
for (const name of ['package.json', 'dist/gui-experimental.cjs', 'LICENSE']) {
  const bytes = await readFile(new URL(name, import.meta.url));
  manifest.files.push({ path: name, bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex') });
}
await writeFile(new URL('package-files.json', import.meta.url), JSON.stringify(manifest, null, 2) + '\n');
console.log(JSON.stringify({ state: 'BUILT_NOT_INSTALLED', bytes: Buffer.byteLength(bundle),
  sha256: createHash('sha256').update(bundle).digest('hex'), externals: [...externals] }, null, 2));
