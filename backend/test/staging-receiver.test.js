const assert = require('node:assert/strict');
const { createHmac } = require('node:crypto');
const { once } = require('node:events');
const test = require('node:test');

test('staging receiver accepts authenticated rehearsal traffic and retains only receipts', async () => {
  const { createReceiver } = await import('../../ops/staging-receiver/server.mjs');
  const credentials = {
    EMAIL_PROVIDER_API_KEY: 'e'.repeat(48),
    OTLP_TOKEN: 't'.repeat(48),
    OBSERVABILITY_ALERT_SIGNING_SECRET: 's'.repeat(48),
  };
  const receipts = [];
  const server = createReceiver(credentials, (line) => receipts.push(JSON.parse(line)));
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');

  const post = (path, body, headers = {}) => fetch('http://127.0.0.1:' + server.address().port + path, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...headers },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
  const sign = (body, timestamp) => ({
    'x-homeservices-alert-timestamp': timestamp,
    'x-homeservices-alert-signature': 'v1=' + createHmac('sha256', credentials.OBSERVABILITY_ALERT_SIGNING_SECRET)
      .update(timestamp + '.' + body).digest('hex'),
  });

  try {
    const email = { recipient: 'synthetic@example.test', templateKey: 'verify', variables: { hidden: 'test-secret-marker' } };
    const mailHeaders = { authorization: 'Bearer ' + credentials.EMAIL_PROVIDER_API_KEY, 'idempotency-key': 'fixture' };
    assert.equal((await post('/email', email)).status, 401);
    assert.equal((await post('/email', { ...email, recipient: 'person@real.invalid' }, mailHeaders)).status, 422);
    assert.equal((await post('/email', email, mailHeaders)).status, 200);

    const now = String(Math.floor(Date.now() / 1000));
    const alert = JSON.stringify({ severity: 'HIGH', schemaVersion: 1 });
    assert.equal((await post('/alerts/high', alert, sign(alert, String(Number(now) - 301)))).status, 401);
    assert.equal((await post('/alerts/high', alert, sign('{}', now))).status, 401);
    assert.equal((await post('/alerts/critical', alert, sign(alert, now))).status, 422);
    assert.equal((await post('/alerts/high', alert, sign(alert, now))).status, 200);

    const otlpHeaders = { authorization: 'Bearer ' + credentials.OTLP_TOKEN };
    assert.equal((await post('/v1/traces', { resourceSpans: [{}] }, mailHeaders)).status, 401);
    assert.equal((await post('/v1/traces', { resourceSpans: [{}] }, otlpHeaders)).status, 200);
    assert.equal((await post('/v1/metrics', { resourceMetrics: [{}] }, otlpHeaders)).status, 200);

    assert.deepEqual(receipts.map(({ path }) => path), ['/email', '/alerts/high', '/v1/traces', '/v1/metrics']);
    assert.ok(receipts.every((receipt) => Object.keys(receipt).length === 3));
    assert.ok(!JSON.stringify(receipts).includes('test-secret-marker'));
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
