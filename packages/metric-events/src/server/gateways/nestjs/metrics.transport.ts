import { BaseTransport } from "@amplitude/analytics-core";
import type { Payload, Response, Transport } from "@amplitude/analytics-types";
import { getCurrentInvoke } from "@codegenie/serverless-express";

export class TransportProvider extends BaseTransport implements Transport {
  async send(serverUrl: string, payload: Payload): Promise<Response | null> {
    const currentInvoke = getCurrentInvoke();
    const [, accessToken] = currentInvoke.event.headers?.Authorization?.split(" ") ?? [];

    try {
      const headers = new Headers({
        "Content-Type": "application/json",
      });

      if (accessToken) {
        headers.set("Authorization", `Bearer ${accessToken}`);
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
    } catch {
      return this.buildResponse({
        code: 500,
      });
    }
  }
}
