import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { createServer } from 'node:http';
import { pathToFileURL } from 'node:url';

const maxBodyBytes = 512 * 1024;
const otlpFields = new Map([
  ['/v1/traces', 'resourceSpans'],
  ['/v1/metrics', 'resourceMetrics'],
]);
const alertSeverities = new Map([
  ['/alerts/high', 'HIGH'],
  ['/alerts/critical', 'CRITICAL'],
]);

function matches(actual, expected) {
  const digest = (value) => createHash('sha256').update(value).digest();
  return typeof actual === 'string' && timingSafeEqual(digest(actual), digest(expected));
}

function reply(response, code, body = {}) {
  response.writeHead(code, { 'content-type': 'application/json' });
  response.end(JSON.stringify(body));
}

async function parseBody(request) {
  const chunks = [];
  let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    if (size > maxBodyBytes) return null;
    chunks.push(chunk);
  }
  const bytes = Buffer.concat(chunks);
  try {
    return { bytes, payload: JSON.parse(bytes.toString('utf8')) };
  } catch {
    return null;
  }
}

export function createReceiver(config, writeReceipt = console.log) {
  for (const key of ['EMAIL_PROVIDER_API_KEY', 'OTLP_TOKEN', 'OBSERVABILITY_ALERT_SIGNING_SECRET']) {
    if (typeof config[key] !== 'string' || config[key].length < 32) {
      throw new Error('Missing or short staging receiver credential: ' + key);
    }
  }
  if (new Set([config.EMAIL_PROVIDER_API_KEY, config.OTLP_TOKEN, config.OBSERVABILITY_ALERT_SIGNING_SECRET]).size !== 3) {
    throw new Error('Staging receiver credentials must be distinct.');
  }

  return createServer({ requestTimeout: 10_000 }, async (request, response) => {
    const path = request.url;
    if (request.method === 'GET' && path === '/health/ready') return reply(response, 200);
    const otlpField = otlpFields.get(path);
    const severity = alertSeverities.get(path);
    if (request.method !== 'POST' || (!otlpField && !severity && path !== '/email')) return reply(response, 404);

    const credentials = path === '/email' ? config.EMAIL_PROVIDER_API_KEY : config.OTLP_TOKEN;
    if (!severity && !matches(request.headers.authorization, 'Bearer ' + credentials)) return reply(response, 401);
    const timestamp = request.headers['x-homeservices-alert-timestamp'];
    if (severity && (!/^\d{10}$/.test(timestamp) || Math.abs(Date.now() / 1000 - Number(timestamp)) > 300)) {
      return reply(response, 401);
    }
    if (request.headers['content-type']?.split(';')[0] !== 'application/json') return reply(response, 415);
    if (Number(request.headers['content-length']) > maxBodyBytes) return reply(response, 413);

    let body;
    try {
      body = await parseBody(request);
    } catch {
      return reply(response, 400);
    }
    if (!body) return reply(response, 400);
    const { bytes, payload } = body;
    if (severity) {
      const signature = createHmac('sha256', config.OBSERVABILITY_ALERT_SIGNING_SECRET)
        .update(timestamp + '.').update(bytes).digest('hex');
      if (!matches(request.headers['x-homeservices-alert-signature'], 'v1=' + signature)) return reply(response, 401);
      if (payload?.severity !== severity || payload.schemaVersion !== 1) return reply(response, 422);
    } else if (otlpField) {
      if (!Array.isArray(payload?.[otlpField]) || payload[otlpField].length === 0) return reply(response, 422);
    } else if (typeof payload?.recipient !== 'string' || !/^[^@\s]+@(?:example\.(?:com|net|org)|[^@\s]+\.test)$/i.test(payload.recipient)
        || typeof payload.templateKey !== 'string' || !request.headers['idempotency-key']) {
      return reply(response, 422);
    }
    writeReceipt(JSON.stringify({ event: 'staging_receiver.accepted', path, bytes: bytes.length }));
    return reply(response, 200);
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (process.env.DEPLOYMENT_TARGET !== 'staging') throw new Error('This receiver requires DEPLOYMENT_TARGET=staging.');
  createReceiver(process.env).listen(Number(process.env.PORT || 3000), '0.0.0.0');
}
