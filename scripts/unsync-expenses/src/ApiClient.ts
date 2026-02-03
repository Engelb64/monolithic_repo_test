import { createAxios, HttpClient } from "@core/common/src";

export default class ApiClient {
  protected baseUrl: string;
  protected client: HttpClient | null;
  protected login: string;
  protected password: string;

  constructor(baseUrl: string, login: string, password: string) {
    this.baseUrl = baseUrl;
    this.client = null;
    this.login = login;
    this.password = password;

    this.getClient = this.getClient.bind(this);
  }

  async getClient(): Promise<HttpClient> {
    if (!this.client) {
      const encodedAuth = Buffer.from(`${this.login}:${this.password}`).toString("base64");
      const url = `${this.baseUrl}/oauth/v3.0/token`;
      const headers = { Authorization: `Basic ${encodedAuth}` };
      const response = await createAxios().post(url, null, { headers });
      const token = response.data.access_token;

      this.client = new HttpClient({
        baseURL: this.baseUrl,
        transformResponse: (res) => JSON.parse(res),
        transformRequest: (req) => JSON.stringify(req),
        headers: { Authorization: `Bearer ${token}` },
      });
    }

    return this.client;
  }
}
