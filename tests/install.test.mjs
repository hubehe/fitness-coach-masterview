import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const read = (path, encoding) => readFile(new URL(`../${path}`, import.meta.url), encoding);
const site = 'https://example.test/fitness-coach-masterview/';
const size = png => `${png.readUInt32BE(16)}x${png.readUInt32BE(20)}`;

test('skrót otwiera aplikację w podkatalogu strony', async () => {
  const manifest = JSON.parse(await read('manifest.webmanifest', 'utf8'));
  const address = new URL('manifest.webmanifest', site);
  assert.equal(new URL(manifest.start_url, address).href, site);
  assert.equal(new URL(manifest.scope, address).href, site);
  assert.equal(new URL(manifest.id, new URL(manifest.start_url, address)).href, site);
  assert.equal(manifest.short_name, 'APH');
});

test('ikony istnieją i mają podane wymiary', async () => {
  const { icons } = JSON.parse(await read('manifest.webmanifest', 'utf8'));
  assert.deepEqual(icons.map(icon => icon.purpose ?? 'any'), ['any', 'any', 'maskable']);
  for (const { src, sizes } of icons) {
    const png = await read(src);
    assert.equal(png.toString('latin1', 1, 4), 'PNG');
    assert.equal(size(png), sizes, src);
  }
  assert.equal(size(await read('assets/icons/apple-touch-icon.png')), '180x180');
});

test('strona wskazuje istniejące pliki względnym adresem i nie dodaje service workera', async () => {
  const page = await read('index.html', 'utf8'), app = await read('assets/v3.js', 'utf8');
  const links = [...page.matchAll(/<link rel="(manifest|icon|apple-touch-icon)"[^>]* href="([^"]+)"/g)];
  assert.deepEqual(links.map(([, rel]) => rel), ['manifest', 'icon', 'apple-touch-icon']);
  for (const [, , href] of links) {
    assert.match(href, /^\.\//);
    await read(href);
  }
  assert.doesNotMatch(page + app, /serviceWorker/);
});
