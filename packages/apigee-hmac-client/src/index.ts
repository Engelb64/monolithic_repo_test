import * as https from "https";
import { URL } from "url";
import axios, { type AxiosRequestConfig, type AxiosResponse } from "axios";
import * as CryptoJS from "crypto-js";

export type SSLConfig = {
  cert: string;
  key: string;
  passphrase?: string;
  rejectUnauthorized?: boolean;
};

export type ApigeeClientConfig = {
  baseURL: string;
  key: string;
  secret: string;
  ssl?: SSLConfig;
};

export type RequestOptions = {
  data?: any;
  method?: string;
  url?: string;
} & Omit<AxiosRequestConfig, "method" | "url" | "data">;

export class ApigeeClient {
  private readonly key: string;
  private readonly secret: string;
  private readonly sslConfig?: SSLConfig;
  private readonly httpsAgent?: https.Agent;
  private readonly baseURL: string;

  constructor(config: ApigeeClientConfig) {
    this.key = config.key;
    this.secret = config.secret;
    this.sslConfig = config.ssl;
    this.baseURL = config.baseURL;
    this.httpsAgent = this.createHttpsAgent();
  }

  private createHttpsAgent(): https.Agent | undefined {
    if (!this.sslConfig?.cert || !this.sslConfig?.key) {
      return undefined;
    }

    try {
      const cert = Buffer.from(this.sslConfig.cert, "utf8");
      const key = Buffer.from(this.sslConfig.key, "utf8");

      const agentOptions: https.AgentOptions = {
        cert,
        key,
        rejectUnauthorized: this.sslConfig.rejectUnauthorized !== false,
      };

      if (this.sslConfig.passphrase) {
        agentOptions.passphrase = this.sslConfig.passphrase;
      }

      return new https.Agent(agentOptions);
    } catch (error) {
      throw new Error(`Error loading SSL certificates: ${(error as Error).message}`);
    }
  }

  private generateNonce(length = 36): string {
    const charset = "abcdefghijklmnopqrstuvwxyz0123456789";
    let nonce = "";
    for (let i = 0; i < length; i++) {
      nonce += charset.charAt(Math.floor(Math.random() * charset.length));
    }
    return nonce;
  }

  private generateHmacSignature(method: string, url: string, payload = ""): string {
    const ts = Number.parseInt(Date.now().toString());
    const nonce = this.generateNonce();

    const parsedUrl = new URL(url, this.baseURL);
    const host = parsedUrl.hostname;
    const port = parsedUrl.port || "443";
    const resourceUri = parsedUrl.pathname + parsedUrl.search;

    const hashPayload = CryptoJS.HmacSHA256(payload, this.secret);
    const hashBase64Payload = CryptoJS.enc.Base64.stringify(hashPayload);

    const macInput = `${ts}\n${nonce}\n${method}\n${resourceUri}\n${host}\n${port}\n${hashBase64Payload}\n`;

    const hashMac = CryptoJS.HmacSHA256(macInput, this.secret);
    const hashBase64Mac = CryptoJS.enc.Base64.stringify(hashMac);

    const signature = `MAC id="${this.key}",ts="${ts}",nonce="${nonce}", bodyhash="${hashBase64Payload}", mac="${hashBase64Mac}"`;

    return signature;
  }

  public async request<T = any>(
    options: RequestOptions & { method: string; url: string },
  ): Promise<AxiosResponse<T>> {
    const { method = "GET", url, data = "", headers = {}, ...axiosOptions } = options;

    const payload = typeof data === "string" ? data : JSON.stringify(data);
    const signature = this.generateHmacSignature(method.toUpperCase(), url, payload);

    const config: AxiosRequestConfig = {
      method: method as any,
      url: new URL(url, this.baseURL).href,
      headers: {
        Authorization: signature,
        "Content-Type": "application/json",
        "x-amex-api-key": this.key,
        ...headers,
      },
      ...axiosOptions,
    };

    if (data) {
      config.data = data;
    }

    if (this.httpsAgent) {
      config.httpsAgent = this.httpsAgent;
    }

    try {
      const response = await axios<T>(config);
      return response;
    } catch (error) {
      console.error("Request failed:", error);
      throw error;
    }
  }

  public async get<T = any>(url: string, options: RequestOptions = {}): Promise<AxiosResponse<T>> {
    return this.request<T>({ method: "GET", url, ...options });
  }

  public async post<T = any>(
    url: string,
    data?: any,
    options: RequestOptions = {},
  ): Promise<AxiosResponse<T>> {
    return this.request<T>({ method: "POST", url, data, ...options });
  }

  public async put<T = any>(
    url: string,
    data?: any,
    options: RequestOptions = {},
  ): Promise<AxiosResponse<T>> {
    return this.request<T>({ method: "PUT", url, data, ...options });
  }

  public async delete<T = any>(
    url: string,
    options: RequestOptions = {},
  ): Promise<AxiosResponse<T>> {
    return this.request<T>({ method: "DELETE", url, ...options });
  }

  public async patch<T = any>(
    url: string,
    data?: any,
    options: RequestOptions = {},
  ): Promise<AxiosResponse<T>> {
    return this.request<T>({ method: "PATCH", url, data, ...options });
  }
}

export default ApigeeClient;
