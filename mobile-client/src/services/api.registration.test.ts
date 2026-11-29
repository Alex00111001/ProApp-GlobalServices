import axios, { type AxiosAdapter } from 'axios';
import * as SecureStore from 'expo-secure-store';

jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(async () => null),
  setItemAsync: jest.fn(async () => {}),
}));

test('registration consumes the server response and stores its legacy access token', async () => {
  const payload = {
    email: 'fixture@example.test', password: 'test-password-only', firstName: 'Test', lastName: 'Professional',
    phone: '+34123456789', role: 'PROFESSIONAL' as const, countryCode: 'ES', locale: 'es',
    acceptTerms: true as const, acceptPrivacy: true as const, marketingConsent: false,
    termsVersion: 'fixture', privacyVersion: 'fixture',
  };
  const response = {
    message: 'User registered successfully',
    user: { id: '00000000-0000-4000-8000-000000000001', email: payload.email, phone: payload.phone, firstName: payload.firstName, lastName: payload.lastName, role: payload.role, countryCode: payload.countryCode, createdAt: '2027-01-01T00:00:00.000Z' },
    token: 'synthetic-access-token', accessToken: 'synthetic-access-token', refreshToken: 'x'.repeat(32),
    session: { id: '00000000-0000-4000-8000-000000000002', status: 'ACTIVE', expiresAt: '2027-01-02T00:00:00.000Z', lastSeenAt: null, createdAt: '2027-01-01T00:00:00.000Z', current: true },
  };
  const transport = jest.fn<ReturnType<AxiosAdapter>, Parameters<AxiosAdapter>>(async (config) => ({
    config, data: response, headers: {}, status: 201, statusText: 'Created',
  }));
  const create = axios.create.bind(axios);
  const spy = jest.spyOn(axios, 'create').mockImplementation((config) => create({ ...config, adapter: transport }));
  let apiClient: typeof import('./api').apiClient;
  try {
    ({ apiClient } = require('./api'));
  } finally {
    spy.mockRestore();
  }

  await expect(apiClient.register(payload)).resolves.toEqual(response);
  expect(transport).toHaveBeenCalledTimes(1);
  const [config] = transport.mock.calls[0];
  expect(config.method).toBe('post');
  expect(config.url).toBe('/auth/register');
  expect(JSON.parse(config.data)).toEqual(payload);
  expect(SecureStore.setItemAsync).toHaveBeenCalledWith('auth_token', response.token);
  expect(SecureStore.setItemAsync).toHaveBeenCalledWith('user_data', JSON.stringify(response));
});
