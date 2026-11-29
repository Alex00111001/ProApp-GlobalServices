const assert = require('node:assert/strict');
const test = require('node:test');
const vm = require('node:vm');
const { stripTypeScriptTypes } = require('node:module');
const Ajv = require('ajv/dist/2020');
const addFormats = require('ajv-formats');
const { REQUEST_EVIDENCE, consumerMethod } = require('../scripts/api-contract/consumer-request-evidence');
const { buildInventory } = require('../scripts/api-contract/inventory-command');
const { buildOpenApi } = require('../scripts/api-contract/openapi-command');
const { createBookingSchema, loginSchema } = require('../src/validators/auth.validators');
const { bookingCancellationBody, bookingRejectionBody, paymentConfirmationBody, bookingIdParams, bookingListQuery } = require('../src/validators/legacy-request.validators');
const { normalizeBookingPayload } = require('../src/shared/http/compatibility');
const { bookingInputContext } = require('../src/contracts/booking.inputs');
const { divisionQuery, marketCode, registrationSchemaQuery } = require('../src/validators/markets.validators');
const { uuid, booking } = require('./helpers/input-contract-cases');

const inventory = buildInventory();
const api = buildOpenApi(inventory);
const ajv = new Ajv({ strict: false }); addFormats(ajv);
async function executeActualConsumer(entry, args, data = { user: { role: 'PROFESSIONAL' }, booking: { id: uuid } }) {
  const { source } = consumerMethod(entry);
  const script = entry.consumer === 'Customer mobile' ? `class Consumer { ${source} }; new Consumer()` : `const consumer = { ${source} }; consumer`;
  const calls = [];
  const transport = Object.fromEntries(['post', 'get'].map((method) => [method, async (url, body, config) => {
    calls.push({ method: method.toUpperCase(), url, body: body === undefined ? undefined : JSON.parse(JSON.stringify(body)), config });
    return { data };
  }]));
  // Only the network and device storage are isolated. The request-building production method is executed unchanged.
  const consumer = vm.runInNewContext(stripTypeScriptTypes(script, { mode: 'strip' }), {
    client: transport, Date, Number, JSON, SecureStore: { setItemAsync: async () => {} }, TOKEN_KEY: 'test-storage-key',
  });
  consumer.client = transport;
  const response = await consumer[entry.method](...args);
  assert.equal(calls.length, 1);
  return { ...calls[0], response };
}

function registrationResponseFor(actorType) {
  const capabilities = { professionalServiceAreas: true, fixtureExtension: { source: 'synthetic' } };
  return {
    market: { code: 'ES', countryCode: 'ES', status: 'ACTIVE', currencyCode: 'EUR', defaultLocale: 'es-ES', supportedLocales: ['es-ES', 'en'], capabilities },
    actorType, policyVersion: 1, schemaVersion: 'market-policy:ES:1:fixturehash1', locale: actorType === 'CLIENT' ? 'en' : 'es-ES',
    identityDocuments: [{ type: 'DNI', aliases: [], labelKey: 'identity.dni', required: true, constraints: { maxLength: 64 } }],
    identitySelection: 'ONE_OF',
    geography: { levels: [{ type: 'AUTONOMOUS_COMMUNITY', level: 1, required: true, displayKey: 'fixture.geography' }] },
    address: { fields: [{ key: 'line1', required: true, maxLength: 200, displayKey: 'fixture.address' }], coordinates: 'OPTIONAL' },
    capabilities,
  };
}

function assertProjectedResponse(operation, response) {
  const schema = operation.responses['200'].content['application/json'].schema;
  assert.equal(ajv.compile({ ...schema, components: api.components })(response), true);
}

const publicMarketReads = new Set(['GET /api/v1/markets', 'GET /api/v1/markets/{marketCode}/divisions']);
for (const entry of REQUEST_EVIDENCE.filter(({ operation }) => publicMarketReads.has(operation))) {
  test(`${entry.consumer} ${entry.method}: execute the public market HTTP consumer`, async () => {
    const divisions = entry.operation.endsWith('/divisions');
    const args = divisions ? ['ES', uuid] : [];
    const registration = registrationResponseFor('CLIENT');
    const response = divisions ? {
      items: [{ id: 'fixture-child-division', parentId: uuid, level: 2, typeKey: 'PROVINCE', canonicalCode: 'fixture-code',
        canonicalName: 'Fixture Province', displayNames: { en: 'Fixture Province' }, sourceVersion: 'fixture-version' }],
      pagination: { page: 1, limit: 100, total: 1, totalPages: 1 },
    } : { items: [registration.market] };
    const sent = await executeActualConsumer(entry, args, response);

    const expectedPath = divisions ? '/v1/markets/ES/divisions' : '/v1/markets';
    assert.equal(sent.method, 'GET');
    assert.equal(sent.url, expectedPath);
    if (divisions) {
      assert.deepEqual(divisionQuery.parse(sent.body.params), { parentId: uuid, page: 1, limit: 100 });
      const firstPage = await executeActualConsumer(entry, ['ES'], { items: [], pagination: { page: 1, limit: 100, total: 0, totalPages: 0 } });
      assert.deepEqual(divisionQuery.parse(firstPage.body.params), { page: 1, limit: 100 });
      assertProjectedResponse(api.paths['/api/v1/markets/{marketCode}/divisions'].get, firstPage.response);
    } else assert.equal(sent.body, undefined);

    assert.equal(sent.response, response);
    const path = entry.operation.split(' ')[1];
    assertProjectedResponse(api.paths[path].get, response);
    assert.ok(inventory.consumers.some((call) => call.operation === entry.operation
      && call.file === entry.file && call.inputCompatibilityEvidence?.method === entry.method));
  });
}

for (const entry of REQUEST_EVIDENCE.filter(({ operation }) => !publicMarketReads.has(operation))) test(`${entry.consumer} ${entry.method}: execute actual request builder against wire/runtime authority`, async () => {
  const registration = entry.operation === 'GET /api/v1/markets/{marketCode}/registration-schema';
  const actorType = entry.consumer === 'Customer mobile' ? 'CLIENT' : 'PROFESSIONAL';
  const args = entry.method === 'createBooking' ? [{ ...booking, zipCode: booking.postalCode, scheduledTime: '10:30' }, 'consumer-booking-key-001']
    : entry.method === 'login' ? [' PERSON@EXAMPLE.INVALID ', 'unit-placeholder-only']
      : entry.method === 'confirmPayment' ? [uuid, ' pi_example123 ']
        : registration ? (actorType === 'CLIENT' ? ['ES', actorType, 'en'] : ['ES'])
          : entry.method === 'bookings' ? [50] : entry.method === 'getMyBookings' ? [] : [uuid];
  const registrationResponse = registration ? registrationResponseFor(actorType) : undefined;
  const sent = await executeActualConsumer(entry, args, registrationResponse);
  assert.equal(sent.method, entry.operation.split(' ')[0]);
  const route = inventory.routes.find((r) => `${r.method} ${r.path}` === entry.operation);
  assert.ok(route);
  assert.ok(inventory.consumers.some((c) => c.operation === entry.operation && c.file === entry.file && c.inputCompatibilityEvidence?.method === entry.method));
  const path = registration ? sent.url.replace('/markets/ES/', '/markets/{marketCode}/') : sent.url.replace(uuid, '{id}');
  assert.equal(`/api${path}`, route.path);
  const operation = api.paths[route.path][route.method.toLowerCase()];
  if (entry.method === 'createBooking') {
    assert.ok(createBookingSchema.safeParse(normalizeBookingPayload(sent.body)).success);
    assert.equal(bookingInputContext.header.parse(sent.config.headers['Idempotency-Key']), 'consumer-booking-key-001');
    assert.equal(new Date(sent.body.scheduledDate).getHours(), 10);
    assert.equal(new Date(sent.body.scheduledDate).getMinutes(), 30);
    assert.equal(ajv.compile(operation.requestBody.content['application/json'].schema)(sent.body), true);
  } else if (entry.method === 'login' || entry.method === 'confirmPayment') {
    const schema = entry.method === 'login' ? loginSchema : paymentConfirmationBody;
    assert.ok(schema.safeParse(sent.body).success);
    assert.equal(ajv.compile(operation.requestBody.content['application/json'].schema)(sent.body), true);
  } else if (entry.method === 'bookings') {
    assert.deepEqual(bookingListQuery.parse(sent.body.params), { page: 1, limit: 50 });
    const defaultRequest = await executeActualConsumer(entry, []);
    assert.deepEqual(bookingListQuery.parse(defaultRequest.body.params), { page: 1, limit: 50 });
    const smallerRequest = await executeActualConsumer(entry, [5]);
    assert.deepEqual(bookingListQuery.parse(smallerRequest.body.params), { page: 1, limit: 5 });
  } else if (entry.method === 'getMyBookings') {
    assert.equal(sent.body, undefined);
    assert.deepEqual(bookingListQuery.parse({}), { page: 1, limit: 10 });
  } else if (registration) {
    assert.equal(marketCode.parse(sent.url.split('/')[3]), 'ES');
    assert.deepEqual(registrationSchemaQuery.parse(sent.body.params),
      actorType === 'CLIENT' ? { actorType, locale: 'en' } : { actorType });
    assert.equal(sent.response, registrationResponse);
    assertProjectedResponse(operation, registrationResponse);
  } else {
    assert.ok(bookingIdParams.safeParse({ id: uuid }).success);
    assert.equal(sent.body, undefined, 'Professional/Customer sends bodyless lifecycle command.');
    if (entry.method === 'rejectBooking' || entry.method === 'cancelBooking') {
      const schema = entry.method === 'rejectBooking' ? bookingRejectionBody : bookingCancellationBody;
      assert.deepEqual(schema.parse(sent.body), { reason: null });
      assert.equal(operation.requestBody.required, false);
    } else assert.equal(operation['x-homeservices-request-body'], 'IGNORED_BY_RUNTIME_NOT_COMMAND_FIELDS');
  }
});
