import assert from 'node:assert/strict';
import { readFile, writeFile, access } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';

const root = fileURLToPath(new URL('.', import.meta.url));
const output = new URL('./dist/index.html', import.meta.url);
const server = await createServer({
  root, server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom',
});

try {
  const { default: CommercialPage } = await server.ssrLoadModule('/src/pages/CommercialPage.jsx');
  let markup = renderToStaticMarkup(React.createElement(CommercialPage, { route: 'trang-chu' }));
  const manifest = JSON.parse(await readFile(new URL('./dist/.vite/manifest.json', import.meta.url), 'utf8'));
  for (const [source, asset] of Object.entries(manifest)) {
    markup = markup.replaceAll(`/${source}`, `/${asset.file}`);
  }
  assert.ok(!markup.includes('/src/'), 'Prerendered images must reference built assets');
  for (const match of markup.matchAll(/\/assets\/[^"'()\s<>]+/g)) {
    await access(new URL(`./dist${match[0]}`, import.meta.url));
  }
  const template = await readFile(output, 'utf8');
  assert.ok(template.includes('<div id="root"></div>'), 'Missing application root');
  const html = template.replace('<div id="root"></div>', `<div id="root">${markup}</div>`);
  assert.ok(html.includes('Gội đầu dưỡng sinh khu vực Quận 8'));
  assert.ok(html.includes('115 Bùi Điền'));
  assert.equal((html.match(/class="combo-card combo-card-[1-4]"/g) || []).length, 4);
  const business = JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
  assert.equal(business['@type'], 'DaySpa');
  assert.equal(business.url, 'https://goinhadau.com/');
  assert.equal(business.address.addressCountry, 'VN');
  await writeFile(output, html);
  console.log('Prerendered homepage with service menu, contact details and built asset URLs.');
} finally {
  await server.close();
}
