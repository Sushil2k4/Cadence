import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { Script } from 'node:vm';
import { strict as assert } from 'node:assert';

// Publish only the browser assets. No Electron runtime or external bundler.
const root = new URL('./', import.meta.url);
const output = new URL('dist/web/', root);
const read = name => readFileSync(new URL(name, root), 'utf8');
const html = read('index.html');
const manifest = JSON.parse(read('manifest.webmanifest'));
const scripts = [...html.matchAll(/<script src="([^"]+)"/g)].map(match => match[1]);
const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map(match => match[1]);
assert.equal(ids.length, new Set(ids).size, 'Duplicate HTML id');
assert.deepEqual(scripts, ['engine.js', 'ui.js', 'bridge.js']);
for (const file of scripts) {
  const source = read(file);
  new Script(source, { filename: file });
  for (const [, id] of source.matchAll(/\$\('([\w-]+)'\)/g)) {
    assert(ids.includes(id), file + ' references missing element #' + id);
  }
}
for (const [, id] of html.matchAll(/<use href="#([^"]+)"/g)) {
  assert(ids.includes(id), 'Missing icon ' + id);
}
const assets = new Set(['studio.css', 'manifest.webmanifest', ...scripts]);
for (const icon of manifest.icons) assets.add(icon.src);
mkdirSync(output, { recursive: true });
for (const file of assets) copyFileSync(new URL(file, root), new URL(file, output));
// The file:// desktop renderer cannot request a web manifest.
writeFileSync(new URL('index.html', output), html.replace('</head>',
  '<link rel="manifest" href="manifest.webmanifest">\n</head>'));
console.log('Verified and published ' + (assets.size + 1) + ' static assets to dist/web.');
