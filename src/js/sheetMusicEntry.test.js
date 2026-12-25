import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';

test('locked render-only CJS and ESM defaults are the exact public renderAbc function without audio/device access', async () => {
  let forbidden = 0;
  const deny = () => { forbidden++; throw Error('Native audio/device forbidden in import identity test'); };
  globalThis.window = { addEventListener() {}, AudioContext: class { constructor() { deny(); } } };
  globalThis.AudioContext = window.AudioContext;
  const require = createRequire(import.meta.url);
  const pkg = require('abcjs/package.json');
  assert.equal(pkg.version, '6.6.3'); assert.equal(pkg.main, 'index.js');
  assert.equal(pkg.exports, undefined); assert.equal(pkg.module, undefined);
  const publicEntry = require('abcjs');
  const internal = require('abcjs/src/api/abc_tunebook_svg.js');
  const esm = await import('abcjs/src/api/abc_tunebook_svg.js');
  assert.equal(internal, publicEntry.renderAbc); assert.equal(esm.default, internal);
  assert.equal(typeof internal, 'function'); assert.equal(forbidden, 0);
  const source = readFileSync(new URL('./sheetMusic.js', import.meta.url), 'utf8');
  assert.match(source, /import renderAbc from 'abcjs\/src\/api\/abc_tunebook_svg\.js'/);
  assert.match(source, /this\.visualObj = renderAbc\(this\.containerId, scoreABC,/);
  const license = readFileSync(require.resolve('abcjs/LICENSE.md'), 'utf8');
  assert.match(license, /Copyright \(c\) 2009-2024 Paul Rosen and Gregory Dyke/);
  assert.match(license, /The above copyright notice and this permission notice/);
});

test('post-minification notice stays limited to the lazy sheet chunk', async () => {
  const { default: config } = await import('../../vite.config.js');
  const banner = config.build.rolldownOptions.output.postBanner;
  const require = createRequire(import.meta.url);
  const license = readFileSync(require.resolve('abcjs/LICENSE.md'), 'utf8');
  assert.ok(banner({ name: 'sheetMusic' }).includes(license));
  for (const name of ['index', 'drumEngine', 'drumAudio']) assert.equal(banner({ name }), '');
});
