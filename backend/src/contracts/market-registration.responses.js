const { z } = require('zod');
const { defineResponseContract, outputObject, serialized } = require('../shared/http/response-contract');

// Policy members are persisted JSON and may contain historic extension fields.
const marketSummary = outputObject({
  code: z.string(), countryCode: z.string(), status: z.literal('ACTIVE'), currencyCode: z.string(),
  defaultLocale: z.string(), supportedLocales: z.array(z.string()), capabilities: z.json(),
});
const registrationSchema = outputObject({
  market: marketSummary,
  actorType: z.enum(['CLIENT', 'PROFESSIONAL']), policyVersion: z.number().int(),
  schemaVersion: z.string(), locale: z.string(),
  identityDocuments: z.array(outputObject({
    type: z.json().optional(), aliases: z.json(), labelKey: z.json().optional(),
    required: z.boolean(), constraints: outputObject({ maxLength: z.literal(64) }),
  })),
  identitySelection: z.json().optional(),
  geography: outputObject({ levels: z.array(z.object({ required: z.literal(true) }).catchall(z.json())) }),
  address: outputObject({ fields: z.json().optional(), coordinates: z.json().optional() }),
  capabilities: z.json(),
});

const marketRegistrationResponses = Object.freeze({
  markets: defineResponseContract({
    method: 'GET', path: '/api/v1/markets', operationId: 'marketRegistration.markets',
    responses: { 200: {
      ...serialized(outputObject({ items: z.array(marketSummary) })),
      finalizeJson: (parsed, source) => ({
        ...parsed,
        items: parsed.items.map((market, index) => ({ ...market, capabilities: source.items[index].capabilities })),
      }),
    } },
  }),
  divisions: defineResponseContract({
    method: 'GET', path: '/api/v1/markets/{marketCode}/divisions', operationId: 'marketRegistration.divisions',
    responses: { 200: {
      ...serialized(outputObject({
        items: z.array(outputObject({
          id: z.string(), parentId: z.string().nullable(), level: z.number().int(),
          typeKey: z.string(), canonicalCode: z.string(), canonicalName: z.string(),
          displayNames: z.json().nullable(), sourceVersion: z.string(),
        })),
        pagination: outputObject({
          page: z.number().int(), limit: z.number().int(), total: z.number().int(), totalPages: z.number().int(),
        }),
      })),
      finalizeJson: (parsed, source) => ({
        ...parsed,
        items: parsed.items.map((division, index) => ({ ...division, displayNames: source.items[index].displayNames })),
      }),
    } },
  }),
  schema: defineResponseContract({
    method: 'GET', path: '/api/v1/markets/{marketCode}/registration-schema',
    operationId: 'marketRegistration.schema',
    responses: { 200: {
      ...serialized(registrationSchema),
      finalizeJson: (parsed, source) => ({
        ...parsed,
        market: { ...parsed.market, capabilities: source.market.capabilities },
        identityDocuments: parsed.identityDocuments.map((document, index) => ({
          ...document,
          aliases: source.identityDocuments[index].aliases,
          ...(Object.hasOwn(source.identityDocuments[index], 'type') ? { type: source.identityDocuments[index].type } : {}),
          ...(Object.hasOwn(source.identityDocuments[index], 'labelKey') ? { labelKey: source.identityDocuments[index].labelKey } : {}),
        })),
        ...(Object.hasOwn(source, 'identitySelection') ? { identitySelection: source.identitySelection } : {}),
        geography: { levels: source.geography.levels },
        address: {
          ...(Object.hasOwn(source.address, 'fields') ? { fields: source.address.fields } : {}),
          ...(Object.hasOwn(source.address, 'coordinates') ? { coordinates: source.address.coordinates } : {}),
        },
        capabilities: source.capabilities,
      }),
    } },
  }),
});

module.exports = { marketRegistrationResponses };
