import { BaseTransport } from "@amplitude/analytics-core";
import type { Payload, Response, Transport } from "@amplitude/analytics-types";

import type { LegacyContext } from "./types";

export class LegacyTransportProvider extends BaseTransport implements Transport {
  private ctx?: LegacyContext;

  public setCtx(ctx: LegacyContext) {
    this.ctx = ctx;
  }

  async send(serverUrl: string, payload: Payload): Promise<Response | null> {
    if (!this.ctx) {
      return null;
    }

    try {
      const headers = new Headers({
        "Content-Type": "application/json",
      });

      if (this.ctx.accessToken) {
        headers.set("Authorization", `Bearer ${this.ctx.accessToken}`);
      }

      const response = await fetch(serverUrl, {
        method: "POST",
        headers,
        body: JSON.stringify(payload),
      });

      const data = await response.json();

      return this.buildResponse({
        ...data,
        code: response.status,
      });
    } catch (error) {
      this.ctx.logger.error("Error sending metric events", { error });

      return this.buildResponse({
        code: 500,
      });
    }
  }
}
