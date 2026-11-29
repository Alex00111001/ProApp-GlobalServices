const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { stripTypeScriptTypes } = require('node:module');
const root = path.join(__dirname, '..');
test('public pages fetch approved server content and generate metadata before render', () => {
  const source = fs.readFileSync(path.join(root, 'app/[marketCode]/[locale]/[type]/[slug]/page.tsx'), 'utf8');
  assert.match(source, /generateMetadata/);
  assert.match(source, /await fetchPage/);
  assert.match(source, /languages: page\.seo\.alternates/);
  assert.match(source, /notFound\(\)/);
  assert.doesNotMatch(source, /use client|dangerouslySetInnerHTML|Math\.random/);
});
test('sitemap escapes API output and robots default to no crawling while markets are inactive', () => {
  const sitemap = fs.readFileSync(path.join(root, 'app/[marketCode]/[locale]/sitemap.xml/route.ts'), 'utf8');
  const robots = fs.readFileSync(path.join(root, 'app/robots.ts'), 'utf8');
  assert.match(sitemap, /escape\(url\.location\)/);
  assert.match(robots, /disallow: '\/'/);
});
test('public API client is server-only and treats inactive or unsupported content as absent', () => {
  const source = fs.readFileSync(path.join(root, 'lib/content-api.ts'), 'utf8');
  assert.match(source, /import 'server-only'/);
  assert.match(source, /response\.status === 404 \|\| response\.status === 503/);
  assert.doesNotMatch(source, /localStorage|document\.|window\./);
});
test('the Public Web client reads active markets and handles a disabled or unavailable catalog', async () => {
  const source = fs.readFileSync(path.join(root, 'lib/content-api.ts'), 'utf8')
    .replace(/^import 'server-only'\r?\n/, '')
    .replace(/^export /gm, '');
  const base = 'https://api.example.test/api';
  const fixtureMarket = {
    code: 'ES', countryCode: 'ES', status: 'ACTIVE', currencyCode: 'EUR',
    defaultLocale: 'es-ES', supportedLocales: ['es-ES'], capabilities: { registration: true },
  };
  let response = { ok: true, json: async () => ({ items: [fixtureMarket] }) };
  const urls = [];
  // Isolate the network and the Next server-only import; execute the production fetch function.
  const fetchActiveMarkets = vm.runInNewContext(stripTypeScriptTypes(`${source}\nfetchActiveMarkets`), {
    process: { env: { CORE_API_BASE_URL: base } },
    fetch: async (url) => { urls.push(url); return response; },
  });
  assert.deepEqual(await fetchActiveMarkets(), [fixtureMarket]);
  response = { ok: true, json: async () => ({ items: [] }) };
  assert.deepEqual(await fetchActiveMarkets(), []);
  response = { ok: false };
  assert.equal((await fetchActiveMarkets()).length, 0);
  assert.deepEqual(urls, Array(3).fill(`${base}/v1/markets`));
});
test('SSR proxy enforces configured internal redirects, 410 retirement and nonce CSP', () => {
  const source = fs.readFileSync(path.join(root, 'proxy.ts'), 'utf8');
  assert.match(source, /\[301, 308, 410\]/);
  assert.match(source, /status: 410/);
  assert.match(source, /safeInternalPath/);
  assert.match(source, /'nonce-\$\{nonce\}'/);
  assert.doesNotMatch(source, /unsafe-inline'.*script-src|targetPath\.startsWith\('http/);
});
