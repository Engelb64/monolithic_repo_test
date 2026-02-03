import type { ApigeeClientConfig, SSLConfig } from "../index";

export const createMockConfig = (
  overrides: Partial<ApigeeClientConfig> = {},
): ApigeeClientConfig => ({
  key: "test-key",
  secret: "test-secret",
  baseURL: "https://api.example.com",
  ...overrides,
});

export const createMockSSLConfig = (overrides: Partial<SSLConfig> = {}): SSLConfig => ({
  cert: "test-cert-content",
  key: "test-key-content",
  passphrase: "test-passphrase",
  rejectUnauthorized: true,
  ...overrides,
});

export const createMockAxiosResponse = <T = any>(data: T, status = 200) => ({
  data,
  status,
  statusText: "OK",
  headers: {
    "x-amex-api-key": "test-key",
  },
  config: {},
});

export const createMockAxiosError = (message: string, code?: string) => {
  const error = new Error(message);
  (error as any).code = code;
  return error;
};
