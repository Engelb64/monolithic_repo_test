import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ApigeeClient, type ApigeeClientConfig } from "../index";
import {
  createMockAxiosError,
  createMockAxiosResponse,
  createMockConfig,
  createMockSSLConfig,
} from "./utils";

vi.mock("axios", () => ({
  default: vi.fn(),
}));

vi.mock("crypto-js", () => ({
  HmacSHA256: vi.fn(),
  enc: {
    Base64: {
      stringify: vi.fn(),
    },
  },
}));

vi.mock("https", () => ({
  Agent: vi.fn(),
}));

describe("ApigeeClient", () => {
  let client: ApigeeClient;
  let config: ApigeeClientConfig;
  let mockAxios: any;
  let mockCryptoJS: any;
  let mockHttpsAgent: any;

  beforeEach(async () => {
    // Import mocked modules
    const axiosModule = await import("axios");
    mockAxios = axiosModule.default;

    mockCryptoJS = await import("crypto-js");

    const httpsModule = await import("https");
    mockHttpsAgent = httpsModule.Agent;

    config = createMockConfig();

    vi.mocked(mockCryptoJS.HmacSHA256).mockReturnValue("mocked-hash" as any);
    vi.mocked(mockCryptoJS.enc.Base64.stringify).mockReturnValue("mocked-base64");

    vi.mocked(mockHttpsAgent).mockImplementation(() => ({}) as any);

    vi.spyOn(Math, "random").mockReturnValue(0.5);

    vi.spyOn(Date, "now").mockReturnValue(1609459200000); // 2021-01-01T00:00:00.000Z
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe("constructor", () => {
    it("should create instance with basic config", () => {
      client = new ApigeeClient(config);
      expect(client).toBeInstanceOf(ApigeeClient);
    });

    it("should create instance with SSL config", () => {
      const sslConfig = createMockSSLConfig();
      config.ssl = sslConfig;

      client = new ApigeeClient(config);
      expect(client).toBeInstanceOf(ApigeeClient);
      expect(vi.mocked(mockHttpsAgent)).toHaveBeenCalledWith({
        cert: Buffer.from(sslConfig.cert, "utf8"),
        key: Buffer.from(sslConfig.key, "utf8"),
        passphrase: sslConfig.passphrase,
        rejectUnauthorized: true,
      });
    });

    it("should create instance with SSL config without passphrase", () => {
      const sslConfig = createMockSSLConfig({ passphrase: undefined });
      config.ssl = sslConfig;

      client = new ApigeeClient(config);
      expect(vi.mocked(mockHttpsAgent)).toHaveBeenCalledWith({
        cert: Buffer.from(sslConfig.cert, "utf8"),
        key: Buffer.from(sslConfig.key, "utf8"),
        rejectUnauthorized: true,
      });
    });

    it("should set rejectUnauthorized to false when specified", () => {
      const sslConfig = createMockSSLConfig({ rejectUnauthorized: false });
      config.ssl = sslConfig;

      client = new ApigeeClient(config);
      expect(vi.mocked(mockHttpsAgent)).toHaveBeenCalledWith({
        cert: Buffer.from(sslConfig.cert, "utf8"),
        key: Buffer.from(sslConfig.key, "utf8"),
        passphrase: sslConfig.passphrase,
        rejectUnauthorized: false,
      });
    });

    it("should not create https agent when SSL config is incomplete", () => {
      const sslConfig = createMockSSLConfig({ cert: "", key: "" });
      config.ssl = sslConfig;

      client = new ApigeeClient(config);
      expect(vi.mocked(mockHttpsAgent)).not.toHaveBeenCalled();
    });

    it("should throw error when SSL certificate loading fails", () => {
      const sslConfig = createMockSSLConfig();
      config.ssl = sslConfig;

      vi.mocked(mockHttpsAgent).mockImplementation(() => {
        throw new Error("SSL error");
      });

      expect(() => new ApigeeClient(config)).toThrow("Error loading SSL certificates: SSL error");
    });
  });

  describe("request method", () => {
    beforeEach(() => {
      client = new ApigeeClient(config);
    });

    it("should make successful GET request", async () => {
      const mockResponse = createMockAxiosResponse({ data: "test" });
      vi.mocked(mockAxios).mockResolvedValue(mockResponse);

      const result = await client.request({
        method: "GET",
        url: "/test",
      });

      expect(result).toEqual(mockResponse);
      expect(vi.mocked(mockAxios)).toHaveBeenCalledWith({
        method: "GET",
        url: "https://api.example.com/test",
        headers: {
          Authorization: expect.stringContaining('MAC id="test-key"'),
          "Content-Type": "application/json",
          "x-amex-api-key": "test-key",
        },
      });
    });

    it("should make successful POST request with data", async () => {
      const mockResponse = createMockAxiosResponse({ success: true });
      vi.mocked(mockAxios).mockResolvedValue(mockResponse);

      const requestData = { name: "test" };
      const result = await client.request({
        method: "POST",
        url: "/test",
        data: requestData,
      });

      expect(result).toEqual(mockResponse);
      expect(vi.mocked(mockAxios)).toHaveBeenCalledWith({
        method: "POST",
        url: "https://api.example.com/test",
        data: requestData,
        headers: {
          Authorization: expect.stringContaining('MAC id="test-key"'),
          "Content-Type": "application/json",
          "x-amex-api-key": "test-key",
        },
      });
    });

    it("should include https agent when SSL is configured", async () => {
      const sslConfig = createMockSSLConfig();
      config.ssl = sslConfig;
      client = new ApigeeClient(config);

      const mockResponse = createMockAxiosResponse({ data: "test" });
      vi.mocked(mockAxios).mockResolvedValue(mockResponse);

      await client.request({
        method: "GET",
        url: "/test",
      });

      expect(vi.mocked(mockAxios)).toHaveBeenCalledWith({
        method: "GET",
        url: "https://api.example.com/test",
        headers: {
          Authorization: expect.stringContaining('MAC id="test-key"'),
          "Content-Type": "application/json",
          "x-amex-api-key": "test-key",
        },
        httpsAgent: expect.any(Object),
      });
    });

    it("should handle custom headers", async () => {
      const mockResponse = createMockAxiosResponse({ data: "test" });
      vi.mocked(mockAxios).mockResolvedValue(mockResponse);

      await client.request({
        method: "GET",
        url: "/test",
        headers: {
          "X-Custom-Header": "custom-value",
        },
      });

      expect(vi.mocked(mockAxios)).toHaveBeenCalledWith({
        method: "GET",
        url: "https://api.example.com/test",
        headers: {
          Authorization: expect.stringContaining('MAC id="test-key"'),
          "Content-Type": "application/json",
          "X-Custom-Header": "custom-value",
          "x-amex-api-key": "test-key",
        },
      });
    });

    it("should handle string data payload", async () => {
      const mockResponse = createMockAxiosResponse({ success: true });
      vi.mocked(mockAxios).mockResolvedValue(mockResponse);

      const stringData = "plain text data";
      await client.request({
        method: "POST",
        url: "/test",
        data: stringData,
      });

      expect(vi.mocked(mockAxios)).toHaveBeenCalledWith({
        method: "POST",
        url: "https://api.example.com/test",
        data: stringData,
        headers: {
          Authorization: expect.stringContaining('MAC id="test-key"'),
          "Content-Type": "application/json",
          "x-amex-api-key": "test-key",
        },
      });
    });

    it("should throw error when request fails", async () => {
      const mockError = createMockAxiosError("Request failed: Network error");
      vi.mocked(mockAxios).mockRejectedValue(mockError);

      await expect(
        client.request({
          method: "GET",
          url: "/test",
        }),
      ).rejects.toThrow("Request failed: Network error");
    });

    it("should pass through additional axios options", async () => {
      const mockResponse = createMockAxiosResponse({ data: "test" });
      vi.mocked(mockAxios).mockResolvedValue(mockResponse);

      await client.request({
        method: "GET",
        url: "/test",
        timeout: 5000,
        validateStatus: (status) => status < 500,
      });

      expect(vi.mocked(mockAxios)).toHaveBeenCalledWith({
        method: "GET",
        url: "https://api.example.com/test",
        timeout: 5000,
        validateStatus: expect.any(Function),
        headers: {
          Authorization: expect.stringContaining('MAC id="test-key"'),
          "Content-Type": "application/json",
          "x-amex-api-key": "test-key",
        },
      });
    });
  });

  describe("HTTP method shortcuts", () => {
    beforeEach(() => {
      client = new ApigeeClient(config);
      const mockResponse = createMockAxiosResponse({ data: "test" });
      vi.mocked(mockAxios).mockResolvedValue(mockResponse);
    });

    it("should make GET request", async () => {
      await client.get("/test");

      expect(vi.mocked(mockAxios)).toHaveBeenCalledWith({
        method: "GET",
        url: "https://api.example.com/test",
        headers: {
          Authorization: expect.stringContaining('MAC id="test-key"'),
          "Content-Type": "application/json",
          "x-amex-api-key": "test-key",
        },
      });
    });

    it("should make POST request with data", async () => {
      const data = { name: "test" };
      await client.post("/test", data);

      expect(vi.mocked(mockAxios)).toHaveBeenCalledWith({
        method: "POST",
        url: "https://api.example.com/test",
        data,
        headers: {
          Authorization: expect.stringContaining('MAC id="test-key"'),
          "Content-Type": "application/json",
          "x-amex-api-key": "test-key",
        },
      });
    });

    it("should make PUT request with data", async () => {
      const data = { name: "updated" };
      await client.put("/test", data);

      expect(vi.mocked(mockAxios)).toHaveBeenCalledWith({
        method: "PUT",
        url: "https://api.example.com/test",
        data,
        headers: {
          Authorization: expect.stringContaining('MAC id="test-key"'),
          "Content-Type": "application/json",
          "x-amex-api-key": "test-key",
        },
      });
    });

    it("should make DELETE request", async () => {
      await client.delete("/test");

      expect(vi.mocked(mockAxios)).toHaveBeenCalledWith({
        method: "DELETE",
        url: "https://api.example.com/test",
        headers: {
          Authorization: expect.stringContaining('MAC id="test-key"'),
          "Content-Type": "application/json",
          "x-amex-api-key": "test-key",
        },
      });
    });

    it("should make PATCH request with data", async () => {
      const data = { name: "patched" };
      await client.patch("/test", data);

      expect(vi.mocked(mockAxios)).toHaveBeenCalledWith({
        method: "PATCH",
        url: "https://api.example.com/test",
        data,
        headers: {
          Authorization: expect.stringContaining('MAC id="test-key"'),
          "Content-Type": "application/json",
          "x-amex-api-key": "test-key",
        },
      });
    });

    it("should pass options to HTTP method shortcuts", async () => {
      await client.get("/test", {
        timeout: 5000,
        headers: { "X-Custom": "value" },
      });

      expect(vi.mocked(mockAxios)).toHaveBeenCalledWith({
        method: "GET",
        url: "https://api.example.com/test",
        timeout: 5000,
        headers: {
          Authorization: expect.stringContaining('MAC id="test-key"'),
          "Content-Type": "application/json",
          "X-Custom": "value",
          "x-amex-api-key": "test-key",
        },
      });
    });
  });

  describe("signature generation", () => {
    beforeEach(() => {
      client = new ApigeeClient(config);
    });

    it("should generate proper MAC signature format", async () => {
      const mockResponse = createMockAxiosResponse({ data: "test" });
      vi.mocked(mockAxios).mockResolvedValue(mockResponse);

      await client.request({
        method: "GET",
        url: "/test?param=value",
      });

      const authHeader = vi.mocked(mockAxios).mock.calls[0][0].headers["Authorization"];
      expect(authHeader).toMatch(/^MAC id="test-key"/);
      expect(authHeader).toContain('ts="1609459200000"');
      expect(authHeader).toContain('nonce="');
      expect(authHeader).toContain('bodyhash="mocked-base64"');
      expect(authHeader).toContain('mac="mocked-base64"');
    });

    it("should call crypto functions with correct parameters", async () => {
      const mockResponse = createMockAxiosResponse({ data: "test" });
      vi.mocked(mockAxios).mockResolvedValue(mockResponse);

      await client.request({
        method: "POST",
        url: "/test",
        data: { key: "value" },
      });

      // Check that HmacSHA256 was called for both payload and MAC
      expect(vi.mocked(mockCryptoJS.HmacSHA256)).toHaveBeenCalledWith(
        '{"key":"value"}',
        "test-secret",
      );
      expect(vi.mocked(mockCryptoJS.HmacSHA256)).toHaveBeenCalledWith(
        expect.stringContaining("1609459200000\n"), // Fixed: matches actual milliseconds
        "test-secret",
      );
      expect(vi.mocked(mockCryptoJS.enc.Base64.stringify)).toHaveBeenCalledTimes(2);
    });
  });

  describe("nonce generation", () => {
    beforeEach(() => {
      client = new ApigeeClient(config);
    });

    it("should generate nonce with default length", async () => {
      vi.spyOn(Math, "random")
        .mockReturnValueOnce(0.5)
        .mockReturnValueOnce(0.25)
        .mockReturnValueOnce(0.75);

      const mockResponse = createMockAxiosResponse({ data: "test" });
      vi.mocked(mockAxios).mockResolvedValue(mockResponse);

      await client.request({
        method: "GET",
        url: "/test",
      });

      expect(Math.random).toHaveBeenCalled();
    });
  });

  describe("URL parsing", () => {
    beforeEach(() => {
      client = new ApigeeClient(config);
    });

    it("should handle URL with port", async () => {
      const mockResponse = createMockAxiosResponse({ data: "test" });
      vi.mocked(mockAxios).mockResolvedValue(mockResponse);

      client = new ApigeeClient({
        ...config,
        baseURL: "https://api.example.com:8080",
      });

      await client.request({
        method: "GET",
        url: "/test",
      });

      // The MAC should be calculated with the correct port
      expect(vi.mocked(mockCryptoJS.HmacSHA256)).toHaveBeenCalledWith(
        expect.stringContaining("api.example.com\n8080\n"),
        "test-secret",
      );
    });

    it("should handle URL without explicit port (default to 443)", async () => {
      const mockResponse = createMockAxiosResponse({ data: "test" });
      vi.mocked(mockAxios).mockResolvedValue(mockResponse);

      await client.request({
        method: "GET",
        url: "/test",
      });

      expect(vi.mocked(mockCryptoJS.HmacSHA256)).toHaveBeenCalledWith(
        expect.stringContaining("api.example.com\n443\n"),
        "test-secret",
      );
    });

    it("should handle URL with query parameters", async () => {
      const mockResponse = createMockAxiosResponse({ data: "test" });
      vi.mocked(mockAxios).mockResolvedValue(mockResponse);

      await client.request({
        method: "GET",
        url: "/test?param1=value1&param2=value2",
      });

      expect(vi.mocked(mockCryptoJS.HmacSHA256)).toHaveBeenCalledWith(
        expect.stringContaining("/test?param1=value1&param2=value2\n"),
        "test-secret",
      );
    });
  });
});
