const test = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
process.env.DATABASE_URL ||= 'postgresql://user:password@localhost:5432/test';
const { PERMISSIONS, roleGrantsPermission } = require('../src/modules/identity/permission-catalog');
const { getPermissionKeys, hasPermission } = require('../src/modules/identity/authorization.service');
const { inPercentage, matchesRules } = require('../src/modules/configuration/feature-flags.service');
const { EVENT_NAMES, isKnownEvent } = require('../src/modules/growth/events/event-taxonomy');
const { hashIdentifier, resolveSubject, sanitizeMetadata } = require('../src/modules/growth/events/event.service');
const { fingerprintError, normalizeMessage } = require('../src/modules/observability/error.service');
const { shouldRecommendIncident } = require('../src/modules/observability/incident.service');
const { normalizeErrorBody } = require('../src/shared/http/error-contract');
const { validateEnvironment } = require('../src/config/env');
const {
  markOutboxProcessed,
  rescheduleOutboxEvent,
  retryDelayMs,
  sanitizeOutboxError,
} = require('../src/modules/events/outbox.service');

test('administrative roles expose least-privilege permission sets', () => {
  assert.equal(roleGrantsPermission('SUPER_ADMIN', PERMISSIONS.ROLES_MANAGE), true);
  assert.equal(roleGrantsPermission('MARKETING_ADMIN', PERMISSIONS.MARKETING_READ), true);
  assert.equal(roleGrantsPermission('MARKETING_ADMIN', PERMISSIONS.MARKETING_MANAGE), true);
  assert.equal(roleGrantsPermission('ANALYST', PERMISSIONS.MARKETING_READ), false);
  assert.equal(roleGrantsPermission('MARKETING_ADMIN', PERMISSIONS.PAYOUTS_MANAGE), false);
  assert.equal(roleGrantsPermission('FINANCE_ADMIN', PERMISSIONS.PAYOUTS_MANAGE), true);
  assert.equal(roleGrantsPermission('FINANCE_ADMIN', PERMISSIONS.DISPUTES_READ), true);
  assert.equal(roleGrantsPermission('FINANCE_ADMIN', PERMISSIONS.RECONCILIATION_RUN), true);
  assert.equal(roleGrantsPermission('OPERATIONS_ADMIN', PERMISSIONS.RECONCILIATION_RUN), false);
});

test('database-backed RBAC grants only permissions from active assignments', async () => {
  let query;
  const client = {
    userRoleAssignment: {
      findMany: async (input) => {
        query = input;
        return [{
          role: {
            key: 'FINANCE_ADMIN',
            permissions: [{ permission: { key: PERMISSIONS.PAYOUTS_MANAGE } }],
          },
        }];
      },
    },
  };
  const user = { id: 'user-1', role: 'CLIENT' };
  const keys = await getPermissionKeys(user, client);
  assert.equal(query.where.status, 'ACTIVE');
  assert.equal(keys.has(PERMISSIONS.PAYOUTS_MANAGE), true);
  assert.equal(await hasPermission(user, PERMISSIONS.REFUNDS_MANAGE, client), false);
});

test('legacy ADMIN compatibility bridge remains explicit and database independent', async () => {
  const client = { userRoleAssignment: { findMany: async () => { throw new Error('must not query'); } } };
  assert.equal(await hasPermission({ id: 'legacy', role: 'ADMIN' }, PERMISSIONS.ROLES_MANAGE, client), true);
  assert.equal(await hasPermission(null, PERMISSIONS.DASHBOARD_READ, client), false);
});

test('feature percentage assignment is deterministic', () => {
  const first = inPercentage('new-refunds', 'user-42', 25);
  assert.equal(inPercentage('new-refunds', 'user-42', 25), first);
  assert.equal(inPercentage('new-refunds', 'user-42', 100), true);
  assert.equal(inPercentage('new-refunds', 'user-42', 0), false);
});

test('feature rules require every configured market dimension', () => {
  const rules = { environments: ['production'], countries: ['ES'], percentage: 100 };
  assert.equal(matchesRules('flag', rules, { environment: 'production', country: 'ES', subjectId: '1' }), true);
  assert.equal(matchesRules('flag', rules, { environment: 'production', country: 'MX', subjectId: '1' }), false);
});

test('feature rules fail closed when persisted configuration is malformed', () => {
  assert.equal(matchesRules('flag', { percentage: 101 }, { subjectId: '1' }), false);
  assert.equal(matchesRules('flag', { countries: 'ES' }, { country: 'ES', subjectId: '1' }), false);
  assert.equal(matchesRules('flag', { unknown: true }, { subjectId: '1' }), false);
});

test('event taxonomy keeps customer and professional funnel milestones explicit', () => {
  assert.equal(isKnownEvent('booking_created'), true);
  assert.equal(isKnownEvent('referral_converted'), true);
  assert.equal(isKnownEvent('password_entered'), false);
  assert.equal(new Set(EVENT_NAMES).size, EVENT_NAMES.length);
});

test('event metadata removes credentials recursively', () => {
  assert.deepEqual(sanitizeMetadata({ screen: 'checkout', token: 'secret', email: 'person@example.com', nested: { cvv: '123', phone: '+34123', step: 2 } }), {
    screen: 'checkout',
    nested: { step: 2 },
  });
});

test('production configuration fails closed and accepts an explicit complete configuration', () => {
  const valid = {
    NODE_ENV: 'production',
    PORT: '8080',
    DATABASE_URL: 'postgresql://user:password@database.example:5432/app',
    CORS_ORIGINS: 'https://app.example.com,https://admin.example.com',
    JWT_SECRET: 'a-secure-production-secret-with-32-characters',
    CUSTOMER_SESSION_PEPPER: 'a-separate-customer-session-pepper-32-characters',
    ADMIN_SESSION_PEPPER: 'a-separate-admin-session-pepper-with-32-characters',
    ACCOUNT_ACTION_BASE_URL: 'https://app.example.com',
    EMAIL_PROVIDER: 'http',
    EMAIL_PROVIDER_URL: 'https://email.example.com/deliver',
    EMAIL_PROVIDER_API_KEY: 'a-secure-email-provider-key-with-32-characters',
    STRIPE_API_KEY: `rk_live_${'a'.repeat(32)}`,
    STRIPE_WEBHOOK_SECRET: `whsec_${'b'.repeat(32)}`,
    OTEL_ENABLED: 'true',
    OTEL_EXPORTER_OTLP_ENDPOINT: 'https://otel.example.com',
    OBSERVABILITY_ALERT_WEBHOOK_HIGH_URL: 'https://alerts.example.com/high',
    OBSERVABILITY_ALERT_WEBHOOK_CRITICAL_URL: 'https://alerts.example.com/critical',
    OBSERVABILITY_ALERT_SIGNING_SECRET: 'observability-alert-signing-secret-123456',
    GROWTH_PSEUDONYM_SECRET: 'g'.repeat(40),
  };
  const parsed = validateEnvironment(valid);
  const staging = { ...valid, DEPLOYMENT_TARGET: 'staging', STRIPE_API_KEY: `sk_test_${'c'.repeat(32)}` };
  assert.equal(validateEnvironment(staging).isProduction, true);
  assert.equal(validateEnvironment({ ...staging, STRIPE_API_KEY: '', STRIPE_SECRET_KEY: `rk_test_${'d'.repeat(32)}` }).isProduction, true);
  assert.throws(() => validateEnvironment({ ...staging, STRIPE_API_KEY: valid.STRIPE_API_KEY }), /Stripe keys must be test/);
  assert.throws(() => validateEnvironment({ ...staging, STRIPE_SECRET_KEY: valid.STRIPE_API_KEY }), /Stripe keys must be test/);
  assert.throws(() => validateEnvironment({ ...staging, STRIPE_API_KEY: '', STRIPE_SECRET_KEY: '' }), /Stripe keys must be test/);
  assert.throws(() => validateEnvironment({ ...staging, STRIPE_WEBHOOK_SECRET: '' }), /STRIPE_WEBHOOK_SECRET/);
  assert.throws(() => validateEnvironment({ ...staging, JWT_SECRET: 'short' }), /JWT_SECRET/);
  assert.throws(() => validateEnvironment({ ...staging, CORS_ORIGINS: '*' }), /CORS_ORIGINS/);
  assert.throws(() => validateEnvironment({ ...staging, OTEL_ENABLED: 'false' }), /OTEL_ENABLED/);
  assert.throws(() => validateEnvironment({ ...valid, STRIPE_API_KEY: staging.STRIPE_API_KEY }), /live secret or restricted key/);
  assert.throws(() => validateEnvironment({ ...valid, DEPLOYMENT_TARGET: 'production', STRIPE_API_KEY: staging.STRIPE_API_KEY }), /live secret or restricted key/);
  assert.throws(() => validateEnvironment({ ...staging, NODE_ENV: 'development' }), /requires NODE_ENV=production/);
  assert.throws(() => validateEnvironment({ ...valid, DEPLOYMENT_TARGET: 'production', NODE_ENV: 'development' }), /requires NODE_ENV=production/);
  assert.throws(() => validateEnvironment({ ...valid, DEPLOYMENT_TARGET: 'stagin' }), /DEPLOYMENT_TARGET/);
  const startup = (overrides = {}) => spawnSync(process.execPath, ['-e', `
    require('./src/config/stripe');
    const { refreshCookie } = require('./src/controllers/admin-auth.controller');
    process.stdout.write(refreshCookie('synthetic', new Date('2030-01-01T00:00:00.000Z')));
  `], {
    cwd: require('node:path').resolve(__dirname, '..'),
    env: { NODE_PATH: process.env.NODE_PATH || '', ...staging, ...overrides },
    encoding: 'utf8',
  });
  const stagingStartup = startup();
  assert.equal(stagingStartup.status, 0, stagingStartup.stderr);
  assert.match(stagingStartup.stdout, /(?:^|; )Secure(?:;|$)/);
  assert.match(stagingStartup.stdout, /HttpOnly/);
  assert.match(stagingStartup.stdout, /SameSite=Strict/);
  const invalidStartup = startup({ STRIPE_SECRET_KEY: valid.STRIPE_API_KEY });
  assert.equal(invalidStartup.status, 1);
  assert.match(invalidStartup.stderr, /Stripe keys must be test/);
  assert.equal(parsed.corsOrigins.length, 2);
  assert.equal(parsed.databaseTransactionMaxWaitMs, 10_000);
  assert.equal(parsed.databaseTransactionTimeoutMs, 10_000);
  assert.equal(parsed.trustProxyHops, 0);
  assert.equal(parsed.cashPaymentEnabled, false);
  assert.equal(validateEnvironment({ ...valid, DATABASE_TRANSACTION_MAX_WAIT_MS: '15000' }).databaseTransactionMaxWaitMs, 15_000);
  assert.throws(() => validateEnvironment({ ...valid, DATABASE_TRANSACTION_TIMEOUT_MS: '0' }), /between 1000 and 60000/);
  assert.throws(() => validateEnvironment({ ...valid, TRUST_PROXY_HOPS: '6' }), /between 0 and 5/);
  assert.throws(() => validateEnvironment({ ...valid, CORS_ORIGINS: '*' }), /explicit HTTP/);
  assert.throws(() => validateEnvironment({ ...valid, DATABASE_URL: '' }), /DATABASE_URL/);
  assert.throws(() => validateEnvironment({ ...valid, JWT_SECRET: 'short' }), /JWT_SECRET/);
  assert.throws(() => validateEnvironment({ ...valid, CUSTOMER_SESSION_PEPPER: 'short' }), /CUSTOMER_SESSION_PEPPER/);
  assert.throws(() => validateEnvironment({ ...valid, ADMIN_SESSION_PEPPER: 'short' }), /ADMIN_SESSION_PEPPER/);
  assert.throws(() => validateEnvironment({ ...valid, CONSENT_ATTRIBUTION_ENABLED: 'true' }), /GROWTH_IDENTITY_PROOF_SECRET/);
  assert.equal(validateEnvironment({ ...valid, CONSENT_ATTRIBUTION_ENABLED: 'true', GROWTH_IDENTITY_PROOF_SECRET: 'i'.repeat(40) }).consentAttributionEnabled, true);
  assert.throws(() => validateEnvironment({ ...valid, FINANCIAL_PAYOUT_EXECUTION_ENABLED: 'yes' }), /either true or false/);
  assert.throws(() => validateEnvironment({ ...valid, CASH_PAYMENT_ENABLED: 'true' }), /permanently retired and must remain false/);
});

test('error contract adds stable request correlation and always redacts server failures', () => {
  assert.deepEqual(normalizeErrorBody({
    body: { error: 'Missing token' },
    statusCode: 401,
    requestId: 'request-1',
    correlationId: 'journey-1',
  }), {
    error: 'Missing token',
    code: 'AUTHENTICATION_REQUIRED',
    requestId: 'request-1',
    correlationId: 'journey-1',
  });
  assert.deepEqual(normalizeErrorBody({
    body: { error: 'database password leaked', message: 'stack detail', details: ['secret'] },
    statusCode: 500,
    requestId: 'request-2',
    correlationId: 'journey-2',
  }), {
    error: 'An unexpected error occurred.',
    code: 'INTERNAL_ERROR',
    requestId: 'request-2',
    correlationId: 'journey-2',
  });
});

test('outbox leases are completed conditionally and failures back off or dead-letter', async () => {
  const writes = [];
  const client = { outboxEvent: { updateMany: async (input) => { writes.push(input); return { count: 1 }; } } };
  const lockedAt = new Date('2026-08-31T12:00:00.000Z');
  await markOutboxProcessed({ id: 'event-1', lockedAt }, client);
  await rescheduleOutboxEvent({ id: 'event-2', lockedAt, attempts: 2, error: new Error(`Bearer ${'x'.repeat(32)}`) }, client);
  await rescheduleOutboxEvent({ id: 'event-3', lockedAt, attempts: 8, error: 'failed' }, client);
  assert.deepEqual(writes[0].where, { id: 'event-1', status: 'PROCESSING', lockedAt });
  assert.equal(writes[1].data.status, 'PENDING');
  assert.equal(writes[2].data.status, 'DEAD_LETTER');
  assert.equal(retryDelayMs(2), 2_000);
  assert.equal(sanitizeOutboxError(`Bearer ${'x'.repeat(32)}`), '[REDACTED]');
});

test('event identity derives from the authenticated actor before submitted identifiers', () => {
  const subject = resolveSubject({ userId: 'spoofed', anonymousId: 'anonymous-source' }, { userId: 'trusted' });
  assert.equal(subject.subjectType, 'USER');
  assert.equal(subject.subjectKey, hashIdentifier('USER', 'trusted'));
  assert.notEqual(subject.subjectKey, hashIdentifier('ANONYMOUS', 'anonymous-source'));
});

test('error fingerprints group variable identifiers and numbers', () => {
  const a = fingerprintError({ message: 'Payment 12345 failed for 123e4567-e89b-12d3-a456-426614174000' });
  const b = fingerprintError({ message: 'Payment 67890 failed for 987e6543-e21b-12d3-a456-426614174999' });
  assert.equal(a, b);
  assert.equal(normalizeMessage('order 12345'), 'order :number');
});

test('incident recommendation requires threshold inside the time window', () => {
  assert.equal(shouldRecommendIncident({ severity: 'ERROR', occurrenceCount: 20, firstSeenAt: new Date() }), true);
  assert.equal(shouldRecommendIncident({ severity: 'ERROR', occurrenceCount: 19, firstSeenAt: new Date() }), false);
  assert.equal(shouldRecommendIncident({ severity: 'ERROR', occurrenceCount: 100, firstSeenAt: new Date(Date.now() - 600_000) }), false);
  assert.equal(shouldRecommendIncident({ severity: 'INFO', occurrenceCount: 10_000, firstSeenAt: new Date() }), false);
});
